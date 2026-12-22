import type { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { AuditLog, RefreshToken, User, isValidId } from '../models.js';
export { isValidId };
import type { Role } from '../models.js';

export class HttpError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code ?? 'error';
    this.details = details;
  }
}

export const bad = (msg: string, details?: unknown) => new HttpError(400, msg, 'validation', details);
export const notFound = (msg = 'Not found') => new HttpError(404, msg, 'not_found');
export const forbidden = (msg = 'You do not have permission to do that') => new HttpError(403, msg, 'forbidden');
export const unauthorised = (msg = 'Please sign in') => new HttpError(401, msg, 'unauthorised');
export const conflict = (msg: string) => new HttpError(409, msg, 'conflict');

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export const ok = (res: Response, body: unknown = { ok: true }, status = 200) => res.status(status).json(body);

/* ---------- passwords ---------- */
export const BCRYPT_COST = 12;
export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_COST);
export const checkPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

/* ---------- tokens ---------- */
export interface TokenPayload {
  sub: string;
  role: Role;
  name: string;
}
export const signAccess = (p: TokenPayload) =>
  jwt.sign(p, config.jwtAccessSecret, { expiresIn: `${config.accessTokenMinutes}m` });
export const signRefresh = (p: TokenPayload, jti: string) =>
  jwt.sign({ ...p, jti }, config.jwtRefreshSecret, { expiresIn: `${config.refreshTokenDays}d` });
export const verifyAccess = (token: string) => jwt.verify(token, config.jwtAccessSecret) as TokenPayload & { iat: number; exp: number };
export const verifyRefresh = (token: string) =>
  jwt.verify(token, config.jwtRefreshSecret) as TokenPayload & { jti: string; iat: number; exp: number };

export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const newCode = (digits = 6) => String(crypto.randomInt(0, 10 ** digits)).padStart(digits, '0');
export const newId = () => crypto.randomUUID();

export const REFRESH_COOKIE = 'ps_refresh';
export function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: config.env === 'production',
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: config.refreshTokenDays * 24 * 60 * 60 * 1000,
  });
}
export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
}

export async function issueTokens(req: Request, res: Response, user: { _id: unknown; role: Role; name: string }) {
  const payload: TokenPayload = { sub: String(user._id), role: user.role, name: user.name };
  const jti = newId();
  const refresh = signRefresh(payload, jti);
  await RefreshToken.create({
    userId: user._id,
    tokenHash: sha256(refresh),
    jti,
    expiresAt: new Date(Date.now() + config.refreshTokenDays * 86400 * 1000),
    ip: req.ip,
    userAgent: req.headers['user-agent'] ?? '',
  });
  setRefreshCookie(res, refresh);
  return { accessToken: signAccess(payload), refreshToken: refresh };
}

/* ---------- validation ---------- */
export const zErr = (e: { issues: { path: PropertyKey[]; message: string }[] }) => {
  const fields: Record<string, string> = {};
  for (const i of e.issues) fields[i.path.map(String).join('.') || '_'] = i.message;
  return bad('Please check the highlighted fields', fields);
};

/* ---------- audit ---------- */
export async function audit(
  req: Request,
  action: string,
  targetType?: string,
  targetId?: string,
  meta?: Record<string, unknown>,
) {
  try {
    await AuditLog.create({
      userId: req.user?._id,
      actorName: req.user?.name,
      action,
      targetType,
      targetId,
      ip: req.ip,
      meta,
    });
  } catch (e) {
    console.error('audit failed', e);
  }
}

/* ---------- misc ---------- */
export const toInt = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
};

export function requireBody<T>(body: T | undefined | null, msg = 'Request body is required'): T {
  if (!body) throw bad(msg);
  return body;
}

export const E164 = /^\+[1-9]\d{7,14}$/;

export function normaliseCell(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('0') && digits.length === 10) return '+27' + digits.slice(1);
  if (digits.length === 11 && digits.startsWith('27')) return '+' + digits;
  return '+' + digits.replace(/^\+/, '');
}

export function publicUser(u: Record<string, unknown>) {
  return {
    id: String(u['_id'] ?? u['id'] ?? ''),
    name: u['name'],
    cell: u['cell'],
    email: u['email'],
    role: u['role'],
    status: u['status'],
    mustChangePassword: u['mustChangePassword'] === true,
    suburb: u['suburb'],
    ministries: u['ministries'],
    language: u['language'],
    theme: u['theme'],
    dob: u['dob'],
    memberSince: u['memberSince'],
    consent: u['consent'],
    notifyPrefs: u['notifyPrefs'],
    twoFA: { enabled: (u['twoFA'] as { enabled?: boolean } | undefined)?.enabled ?? false },
    lastLoginAt: u['lastLoginAt'],
  };
}

export function publicEvent(e: Record<string, unknown>, goingCount?: number) {
  return {
    id: String(e['_id']),
    title: e['title'],
    slug: e['slug'],
    start: e['start'],
    end: e['end'],
    place: e['place'],
    description: e['description'],
    category: e['category'],
    image: e['image'],
    capacity: e['capacity'],
    rsvpOpen: e['rsvpOpen'],
    series: e['series'],
    goingCount: goingCount ?? 0,
  };
}

/** 'Ps-' + 8 random characters + one digit: always 12 long, with letters and a number. */
export function newTempPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let out = 'Ps-';
  for (let i = 0; i < 8; i++) out += chars[crypto.randomInt(chars.length)];
  return out + String(crypto.randomInt(10));
}

export function validatePassword(pw: string): string | null {
  if (typeof pw !== 'string' || pw.length < 8) return 'Use at least 8 characters';
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number';
  return null;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const publicUserDoc = User; // re-export for convenience in routes
