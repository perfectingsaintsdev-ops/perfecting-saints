import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { User, RefreshToken } from '../models.js';
import {
  asyncHandler, ok, bad, unauthorised, conflict, E164, normaliseCell, hashPassword, checkPassword,
  validatePassword, issueTokens, signAccess, verifyRefresh, sha256, newId, newCode, zErr, audit,
  publicUser, REFRESH_COOKIE, clearRefreshCookie, setRefreshCookie, toInt,
} from '../lib/util.js';
import { requireAuth } from '../middleware/auth.js';
import { sendMail, mailTemplate, escapeHtml } from '../lib/mail.js';
import { config } from '../config.js';
import { User as UserModel } from '../models.js';

const r = Router();

const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'rate_limited', message: 'Too many attempts. Please wait a minute and try again.' }),
});
const registerLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name'),
  cell: z.string().min(9, 'Please enter a valid cell number'),
  email: z.string().email('Please enter a valid email').optional().or(z.literal('')),
  suburb: z.string().trim().optional(),
  password: z.string().min(8, 'Use at least 8 characters'),
  consent: z.boolean().refine((v) => v === true, 'Please agree to the privacy notice'),
});

r.post('/register', registerLimiter, asyncHandler(async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const pwErr = validatePassword(d.password);
  if (pwErr) throw bad(pwErr, { password: pwErr });
  const cell = normaliseCell(d.cell);
  if (!E164.test(cell)) throw bad('Please enter a valid cell number', { cell: 'Use a number like 082 000 0000' });
  if (await User.exists({ cell })) throw conflict('An account with this cell number already exists. Please log in.');
  if (d.email && (await User.exists({ email: d.email.toLowerCase() }))) throw conflict('An account with this email already exists. Please log in.');
  const user = await User.create({
    name: d.name, cell, email: d.email ? d.email.toLowerCase() : undefined, suburb: d.suburb,
    passwordHash: await hashPassword(d.password), role: 'member', status: 'new',
    consent: { privacyAt: new Date(), directory: false, photos: false },
    memberSince: new Date(),
  });
  await audit(req, 'auth.register', 'User', String(user._id));
  if (user.email) {
    await sendMail({
      to: user.email, subject: 'Welcome to Perfecting Centre Church',
      text: `Hi ${user.name}, welcome! Your account is ready.`,
      html: mailTemplate('Welcome to the family', `<p>Hi ${escapeHtml(user.name)},</p><p>Your Perfecting Centre Church account is ready. Open the app to add your family, see events and find a group.</p>`),
    });
  }
  const tokens = await issueTokens(req, res, user as never);
  ok(res, { user: publicUser(user.toObject()), ...tokens }, 201);
}));

r.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const parsed = z.object({ login: z.string().min(3, 'Enter your cell number or email'), password: z.string().min(1, 'Enter your password') }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const raw = parsed.data.login.trim();
  const cell = normaliseCell(raw);
  const user = await User.findOne({ $or: [{ cell }, { email: raw.toLowerCase() }] }).select('+passwordHash');
  if (!user || !user.passwordHash || !(await checkPassword(parsed.data.password, user.passwordHash))) {
    throw unauthorised('That cell number or email and password do not match');
  }
  if (user.status === 'inactive') throw unauthorised('This account is inactive. Please contact the church office.');
  user.lastLoginAt = new Date();
  await user.save();
  await audit(req, 'auth.login', 'User', String(user._id));
  const tokens = await issueTokens(req, res, user as never);
  ok(res, { user: publicUser(user.toObject()), ...tokens });
}));

r.post('/refresh', asyncHandler(async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] ?? req.body?.refreshToken;
  if (!raw) throw unauthorised('No session');
  let payload;
  try { payload = verifyRefresh(raw); } catch { clearRefreshCookie(res); throw unauthorised('Session expired'); }
  const stored = await RefreshToken.findOne({ tokenHash: sha256(raw), revokedAt: null });
  if (!stored || stored.expiresAt < new Date()) { clearRefreshCookie(res); throw unauthorised('Session expired'); }
  const user = await User.findById(payload.sub);
  if (!user || user.status === 'inactive') { clearRefreshCookie(res); throw unauthorised('Account unavailable'); }
  const jti = newId();
  const newRefresh = (await import('../lib/util.js')).signRefresh({ sub: String(user._id), role: user.role, name: user.name }, jti);
  const newAccess = signAccess({ sub: String(user._id), role: user.role, name: user.name });
  stored.revokedAt = new Date();
  stored.replacedBy = sha256(newRefresh);
  await stored.save();
  await RefreshToken.create({ userId: user._id, tokenHash: sha256(newRefresh), jti, expiresAt: new Date(Date.now() + config.refreshTokenDays * 86400 * 1000), ip: req.ip });
  setRefreshCookie(res, newRefresh);
  ok(res, { accessToken: newAccess, user: publicUser(user.toObject()) });
}));

r.post('/logout', asyncHandler(async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] ?? req.body?.refreshToken;
  if (raw) await RefreshToken.updateOne({ tokenHash: sha256(raw) }, { revokedAt: new Date() });
  clearRefreshCookie(res);
  ok(res, { ok: true });
}));

r.post('/forgot', loginLimiter, asyncHandler(async (req, res) => {
  const parsed = z.object({ login: z.string().min(3) }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const raw = parsed.data.login.trim();
  const user = await User.findOne({ $or: [{ cell: normaliseCell(raw) }, { email: raw.toLowerCase() }] });
  if (user) {
    const code = newCode(6);
    (user as any).resetCode = sha256(code);
    (user as any).resetCodeAt = new Date();
    await User.updateOne({ _id: user._id }, { $set: { resetCode: sha256(code), resetCodeAt: new Date() } });
    if (user.email) await sendMail({ to: user.email, subject: 'Your Perfecting Centre Church code', text: `Your code is ${code}. It expires in 15 minutes.` });
    await audit(req, 'auth.forgot', 'User', String(user._id));
    ok(res, { ok: true, message: 'If that account exists we sent a code.' });
  } else {
    ok(res, { ok: true, message: 'If that account exists we sent a code.' });
  }
}));

r.post('/verify-code', loginLimiter, asyncHandler(async (req, res) => {
  const parsed = z.object({ login: z.string().min(3), code: z.string().length(6) }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const raw = parsed.data.login.trim();
  const user = await User.findOne({ $or: [{ cell: normaliseCell(raw) }, { email: raw.toLowerCase() }] });
  if (!user || (user as any).resetCode !== sha256(parsed.data.code) || !(user as any).resetCodeAt) throw unauthorised('That code is not valid. Check the latest message.');
  if (new Date((user as any).resetCodeAt).getTime() < Date.now() - 15 * 60 * 1000) throw unauthorised('That code has expired. Please ask for a new one.');
  const resetToken = signAccess({ sub: String(user._id), role: user.role, name: user.name } as never);
  ok(res, { ok: true, resetToken });
}));

r.post('/reset', loginLimiter, asyncHandler(async (req, res) => {
  const parsed = z.object({ login: z.string().min(3), code: z.string().length(6), password: z.string().min(8) }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const pwErr = validatePassword(parsed.data.password);
  if (pwErr) throw bad(pwErr, { password: pwErr });
  const raw = parsed.data.login.trim();
  const user = await User.findOne({ $or: [{ cell: normaliseCell(raw) }, { email: raw.toLowerCase() }] });
  if (!user || (user as any).resetCode !== sha256(parsed.data.code)) throw unauthorised('That code is not valid.');
  const sentAt = new Date((user as any).resetCodeAt ?? 0).getTime();
  if (sentAt < Date.now() - 15 * 60 * 1000) throw unauthorised('That code has expired. Please ask for a new one.');
  user.passwordHash = await hashPassword(parsed.data.password);
  await user.save();
  await User.updateOne({ _id: user._id }, { $set: { mustChangePassword: false }, $unset: { resetCode: 1, resetCodeAt: 1 } });
  await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
  await audit(req, 'auth.reset', 'User', String(user._id));
  ok(res, { ok: true });
}));

/* ---- 2FA (TOTP-free: email/cell one-time codes) ---- */
r.post('/2fa/setup', requireAuth, asyncHandler(async (req, res) => {
  const user = req.user!;
  const code = newCode(6);
  await User.updateOne({ _id: user._id }, { $set: { 'twoFA.code': sha256(code), 'twoFA.codeAt': new Date() } });
  if (user.email) await sendMail({ to: user.email, subject: 'Enable two-step sign in', text: `Your Perfecting Centre Church code is ${code}.` });
  ok(res, { ok: true, message: 'We sent a code to your email and cell.' });
}));

r.post('/2fa/verify', requireAuth, asyncHandler(async (req, res) => {
  const parsed = z.object({ code: z.string().length(6), enable: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const user = req.user!;
  const doc = await User.findById(user._id).select('+twoFA.secret');
  const stored = (doc as any)?.twoFA?.code;
  if (!stored || stored !== sha256(parsed.data.code)) throw unauthorised('That code is not valid');
  if (parsed.data.enable !== false) await User.updateOne({ _id: user._id }, { $set: { 'twoFA.enabled': true }, $unset: { 'twoFA.code': 1, 'twoFA.codeAt': 1 } });
  ok(res, { ok: true, enabled: true });
}));

r.post('/2fa/disable', requireAuth, asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user!._id }, { $set: { 'twoFA.enabled': false } });
  ok(res, { ok: true, enabled: false });
}));

export default r;
