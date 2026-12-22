import { Router } from 'express';
import { z } from 'zod';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  User, Visitor, Event, Rsvp, Sermon, Announcement, Message, PrayerRequest, Testimony, CareRequest,
  Group, VolunteerApplication, Roster, Attendance, KidsCheckin, FinanceRecord, InboxMessage, MediaItem,
  DataRequest, AuditLog, Notification, PlanProgress, JournalEntry, ReadingPlan, FunctionRequest,
  KidsClass, Settings,
} from '../models.js';
import { asyncHandler, ok, bad, notFound, zErr, audit, publicUser } from '../lib/util.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { notifyUser } from '../lib/push.js';
import { sendMail, mailTemplate, escapeHtml } from '../lib/mail.js';
import { config } from '../config.js';

const r = Router();
r.use(requireAuth);

const leaders = requireRole('pastor', 'admin');
const financeRoles = requireRole('pastor', 'admin', 'treasurer');

/* ---------------- dashboard ---------------- */
r.get('/dashboard', requireRole('pastor', 'admin', 'secretary', 'treasurer', 'leader', 'media'), asyncHandler(async (_req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [members, visitors, newVisitors, upcoming, rsvps, prayers, care, volunteers, groups, kidsToday, finance, unreadInbox, birthdays, pendingTestimonies, pendingApplications] = await Promise.all([
    User.countDocuments({ status: { $in: ['member', 'leader'] } }),
    Visitor.countDocuments({}),
    Visitor.countDocuments({ stage: 'new' }),
    Event.countDocuments({ published: true, start: { $gte: now } }),
    Rsvp.countDocuments({ status: { $in: ['going', 'checkedIn'] } }),
    PrayerRequest.countDocuments({ status: 'review' }),
    CareRequest.countDocuments({ status: 'open' }),
    VolunteerApplication.countDocuments({ status: 'new' }),
    Group.countDocuments({ open: true }),
    (async () => {
      const d = new Date(); d.setHours(0, 0, 0, 0);
      return KidsCheckin.countDocuments({ serviceDate: { $gte: d }, checkedOutAt: null });
    })(),
    (async () => {
      const [inc] = await FinanceRecord.aggregate([{ $match: { type: 'income', date: { $gte: monthStart } } }, { $group: { _id: null, t: { $sum: '$amount' } } }]);
      const [exp] = await FinanceRecord.aggregate([{ $match: { type: 'expense', date: { $gte: monthStart } } }, { $group: { _id: null, t: { $sum: '$amount' } } }]);
      return { income: inc?.t ?? 0, expense: exp?.t ?? 0 };
    })(),
    InboxMessage.countDocuments({ status: 'new' }),
    (async () => {
      const d = new Date(); d.setDate(d.getDate() + 14);
      const users = await User.find({ dob: { $ne: null }, status: { $in: ['member', 'leader', 'new'] } }).select('name dob').lean();
      const out: { name: string; date: string }[] = [];
      for (const u of users) {
        if (!u.dob) continue;
        const y = new Date(now.getFullYear(), u.dob.getMonth(), u.dob.getDate());
        if (y < now) y.setFullYear(now.getFullYear() + 1);
        if (y <= d) out.push({ name: u.name, date: y.toISOString().slice(0, 10) });
      }
      return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);
    })(),
    Testimony.countDocuments({ status: 'review' }),
    VolunteerApplication.countDocuments({ status: 'new' }),
  ]);
  const nextEvent = await Event.findOne({ published: true, start: { $gte: now } }).sort({ start: 1 }).lean();
  const latestInbox = await InboxMessage.find().sort({ createdAt: -1 }).limit(5).lean();
  ok(res, {
    counts: { members, visitors, newVisitors, upcoming, rsvps, prayers, care, volunteers, groups, kidsToday, unreadInbox, pendingTestimonies, pendingApplications },
    finance,
    birthdays,
    nextEvent: nextEvent ? { id: String(nextEvent._id), title: nextEvent.title, start: nextEvent.start, place: nextEvent.place } : null,
    latestInbox: latestInbox.map((m) => ({ id: String(m._id), name: m.name, subject: m.subject, status: m.status, at: m.createdAt })),
  });
}));

/* ---------------- reports ---------------- */
r.get('/reports', requireRole('pastor', 'admin', 'treasurer', 'leader'), asyncHandler(async (req, res) => {
  const months = Math.min(Number(req.query['months'] ?? 6), 24);
  const since = new Date(); since.setMonth(since.getMonth() - (months - 1)); since.setDate(1); since.setHours(0, 0, 0, 0);
  const [attendance, giving, membersByStatus, visitorsByStage, groups] = await Promise.all([
    Attendance.aggregate([
      { $match: { date: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: { $cond: [{ $eq: ['$type', 'adult'] }, { $ifNull: ['$count', 1] }, 1] } } } },
      { $sort: { _id: 1 } },
    ]),
    FinanceRecord.aggregate([
      { $match: { date: { $gte: since } } },
      { $group: { _id: { m: { $dateToString: { format: '%Y-%m', date: '$date' } }, type: '$type' }, total: { $sum: '$amount' } } },
      { $sort: { '_id.m': 1 } },
    ]),
    User.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Visitor.aggregate([{ $group: { _id: '$stage', n: { $sum: 1 } } }]),
    Group.aggregate([{ $project: { name: 1, members: { $size: { $ifNull: ['$members', []] } } } }]),
  ]);
  const byMonth = new Map<string, { month: string; attendance: number; income: number; expense: number }>();
  for (const a of attendance) byMonth.set(a._id, { month: a._id, attendance: a.total, income: 0, expense: 0 });
  for (const g of giving) {
    const row = byMonth.get(g._id.m) ?? { month: g._id.m, attendance: 0, income: 0, expense: 0 };
    if (g._id.type === 'income') row.income = g.total; else row.expense = g.total;
    byMonth.set(g._id.m, row);
  }
  ok(res, {
    months: [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
    membersByStatus: membersByStatus.map((m) => ({ status: m._id, n: m.n })),
    visitorsByStage: visitorsByStage.map((m) => ({ stage: m._id, n: m.n })),
    groups: groups.map((g) => ({ name: g.name, members: g.members })),
  });
}));

r.get('/export/users.csv', requireRole('pastor', 'admin'), asyncHandler(async (req, res) => {
  const users = await User.find().select('name cell email role status suburb ministries memberSince consent').lean();
  const head = 'name,cell,email,role,status,suburb,ministries,member_since,directory_consent';
  const rows = users.map((u) => [
    u.name, u.cell, u.email ?? '', u.role, u.status, u.suburb ?? '', (u.ministries ?? []).join('|'),
    u.memberSince ? new Date(u.memberSince).toISOString().slice(0, 10) : '', u.consent?.directory ? 'yes' : 'no',
  ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
  await audit(req, 'admin.export.users', 'User', undefined, { count: users.length });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="members.csv"');
  res.send([head, ...rows].join('\r\n'));
}));

/* ---------------- audit log ---------------- */
r.get('/audit-log', requireRole('pastor', 'admin'), asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query['limit'] ?? 100), 500);
  const filter: Record<string, unknown> = {};
  if (req.query['action']) filter['action'] = req.query['action'];
  const items = await AuditLog.find(filter).sort({ at: -1 }).limit(limit).lean();
  ok(res, { items: items.map((a) => ({ id: String(a._id), at: a.at, actor: a.actorName ?? 'system', action: a.action, targetType: a.targetType, targetId: a.targetId, ip: a.ip, meta: a.meta })) });
}));

/* ---------------- POPIA data requests ---------------- */
r.get('/data-requests', requireRole('pastor', 'admin'), asyncHandler(async (_req, res) => {
  const items = await DataRequest.find().sort({ receivedAt: -1 }).lean();
  ok(res, items.map((d) => ({ id: String(d._id), userId: d.userId, name: d.name, email: d.email, type: d.type, receivedAt: d.receivedAt, dueAt: d.dueAt, status: d.status, note: d.note, completedAt: d.completedAt })));
}));

r.patch('/data-requests/:id', requireRole('pastor', 'admin'), asyncHandler(async (req, res) => {
  const parsed = z.object({ status: z.enum(['open', 'in-progress', 'done']), note: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = await DataRequest.findByIdAndUpdate(req.params['id'], { $set: { ...parsed.data, completedAt: parsed.data.status === 'done' ? new Date() : undefined } }, { new: true });
  if (!d) throw notFound('Data request not found');
  await audit(req, 'admin.data-request.update', 'DataRequest', String(d._id), parsed.data as never);
  ok(res, d);
}));

/** Export all personal data for one user (POPIA right of access) */
r.get('/data-requests/:id/export', requireRole('pastor', 'admin'), asyncHandler(async (req, res) => {
  const d = await DataRequest.findById(req.params['id']).lean();
  if (!d || !d.userId) throw notFound('Request not found');
  const uid = d.userId;
  const [user, journal, progress, prayers, care, notifications, rsvps, family] = await Promise.all([
    User.findById(uid).select('-passwordHash -twoFA.secret').lean(),
    JournalEntry.find({ userId: uid }).lean(),
    PlanProgress.find({ userId: uid }).lean(),
    PrayerRequest.find({ userId: uid }).lean(),
    CareRequest.find({ userId: uid }).lean(),
    Notification.find({ userId: uid }).lean(),
    Rsvp.find({ userId: uid }).lean(),
    (async () => null)(),
  ]);
  await audit(req, 'admin.data-request.export', 'User', String(uid));
  ok(res, { exportedAt: new Date().toISOString(), user, journal, progress, prayers, care, notifications, rsvps, family });
}));

/** Execute a delete request: remove personal data, keep anonymised attendance */
r.post('/data-requests/:id/execute-delete', requireRole('pastor', 'admin'), asyncHandler(async (req, res) => {
  const d = await DataRequest.findById(req.params['id']);
  if (!d) throw notFound('Request not found');
  if (d.type !== 'delete') throw bad('This request is not a delete request');
  if (!d.userId) throw bad('No member linked to this request');
  const uid = d.userId;
  const u = await User.findById(uid);
  if (!u) throw notFound('Member not found');
  await audit(req, 'admin.data-request.delete', 'User', String(uid), { name: u.name, cell: u.cell });
  await Attendance.updateMany({ userId: uid }, { $unset: { userId: 1 }, $set: { type: 'visitor' } });
  await Promise.all([
    JournalEntry.deleteMany({ userId: uid }),
    Notification.deleteMany({ userId: uid }),
    PlanProgress.deleteMany({ userId: uid }),
    PrayerRequest.deleteMany({ userId: uid }),
    CareRequest.deleteMany({ userId: uid }),
    u.deleteOne(),
  ]);
  d.status = 'done';
  d.completedAt = new Date();
  await d.save();
  ok(res, { ok: true });
}));

/* ---------------- messages (email / push / whatsapp link) ---------------- */
r.get('/messages', requireRole('pastor', 'admin', 'secretary', 'media'), asyncHandler(async (_req, res) => {
  const items = await Message.find().sort({ createdAt: -1 }).limit(100).lean();
  ok(res, items);
}));

r.post('/messages', requireRole('pastor', 'admin', 'secretary'), asyncHandler(async (req, res) => {
  const parsed = z.object({
    subject: z.string().trim().min(2, 'Add a subject'),
    body: z.string().trim().min(2, 'Write the message'),
    channel: z.enum(['email', 'push', 'whatsapp']).default('email'),
    audience: z.string().default('all'),
    sendAt: z.string().optional(),
    sendNow: z.boolean().optional(),
    testTo: z.string().email().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const msg = await Message.create({ subject: d.subject, body: d.body, channel: d.channel, audience: d.audience, sendAt: d.sendAt ? new Date(d.sendAt) : new Date(), status: 'draft', by: req.user!._id });

  if (d.testTo) {
    const out = await sendMail({ to: d.testTo, subject: d.subject, text: d.body, html: mailTemplate(escapeHtml(d.subject), `<p>${escapeHtml(d.body).replace(/\n/g, '<br>')}</p>`) });
    return ok(res, { ok: true, test: out });
  }
  if (!d.sendNow) return ok(res, { ok: true, status: 'draft', id: String(msg._id) }, 201);

  const filter: Record<string, unknown> = { status: { $in: ['member', 'leader', 'new'] } };
  if (d.audience === 'members') filter['status'] = { $in: ['member', 'leader'] };
  if (d.audience === 'leaders') filter['role'] = { $in: ['pastor', 'admin', 'leader', 'secretary', 'treasurer', 'media'] };
  if (d.audience === 'visitors') filter['status'] = 'new';
  const users = await User.find(filter).select('name email cell notifyPrefs role').lean();
  let sent = 0; let skipped = 0; let failed = 0;
  for (const u of users) {
    if (d.channel === 'email') {
      if (!u.email || u.notifyPrefs?.announcements === false && d.audience !== 'all') { skipped++; continue; }
      const out = await sendMail({ to: u.email, subject: d.subject, text: d.body, html: mailTemplate(escapeHtml(d.subject), `<p>Hi ${escapeHtml(u.name)},</p><p>${escapeHtml(d.body).replace(/\n/g, '<br>')}</p>`) });
      if (out.sent) sent++; else if (out.skipped === 'SMTP not configured') { skipped++; } else failed++;
    } else if (d.channel === 'push') {
      if (u.notifyPrefs?.announcements === false) { skipped++; continue; }
      await notifyUser(String((u as { _id?: unknown })._id), d.subject, d.body, 'message', '/app/notifications');
      sent++;
    } else {
      // WhatsApp: wa.me links only, no API. Store the list of links.
      if (!u.cell) skipped++; else sent++;
    }
  }
  msg.status = 'sent';
  msg.sentAt = new Date();
  msg.stats = { sent, skipped, failed };
  await msg.save();
  await audit(req, 'admin.message.send', 'Message', String(msg._id), { channel: d.channel, sent, skipped, failed });
  ok(res, { ok: true, status: 'sent', stats: { sent, skipped, failed }, id: String(msg._id) });
}));

/** WhatsApp share links for a message (never sends automatically) */
r.get('/messages/:id/whatsapp-links', requireRole('pastor', 'admin', 'secretary'), asyncHandler(async (req, res) => {
  const msg = await Message.findById(req.params['id']).lean();
  if (!msg) throw notFound('Message not found');
  const users = await User.find({ status: { $in: ['member', 'leader', 'new'] } }).select('name cell').lean();
  const text = encodeURIComponent(`${msg.subject}\n\n${msg.body ?? ''}`);
  ok(res, users.filter((u) => u.cell).map((u) => ({ name: u.name, cell: u.cell, link: `https://wa.me/${u.cell.replace(/^\+/, '')}?text=${text}` })));
}));

/* ---------------- backups ---------------- */
r.get('/backups', requireRole('pastor', 'admin'), asyncHandler(async (_req, res) => {
  const dir = path.join(config.apiRoot, 'backups');
  if (!fs.existsSync(dir)) return ok(res, { items: [], mongodump: checkMongodump() });
  const items = fs.readdirSync(dir).filter((f) => f.endsWith('.gz') || f.endsWith('.json')).map((f) => {
    const st = fs.statSync(path.join(dir, f));
    return { file: f, size: st.size, at: st.mtime };
  }).sort((a, b) => b.at.getTime() - a.at.getTime());
  ok(res, { items, mongodump: checkMongodump() });
}));

let mongodumpChecked: boolean | null = null;
function checkMongodump(): boolean {
  if (mongodumpChecked !== null) return mongodumpChecked;
  try {
    execFileSync('mongodump', ['--version'], { stdio: 'ignore' });
    mongodumpChecked = true;
  } catch {
    mongodumpChecked = false;
  }
  return mongodumpChecked;
}

r.post('/backup', requireRole('pastor', 'admin'), asyncHandler(async (req, res) => {
  if (!config.mongoUri) throw bad('MONGODB_URI is not configured');
  if (process.env['VERCEL']) throw new (await import('../lib/util.js')).HttpError(501, 'Backups are not available on this hosting. Use MongoDB Atlas backups.', 'backup_unavailable');
  const dir = path.join(config.apiRoot, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archive = path.join(dir, `ps-backup-${stamp}.gz`);
  const result = await runMongodump(archive);
  if (!result.ok) throw new (await import('../lib/util.js')).HttpError(501, result.message, 'backup_unavailable');
  const st = fs.statSync(archive);
  await audit(req, 'admin.backup.create', 'Backup', path.basename(archive));
  ok(res, { ok: true, file: path.basename(archive), size: st.size }, 201);
}));

function runMongodump(archive: string): Promise<{ ok: boolean; message: string }> {
  return new Promise((resolve) => {
    execFile('mongodump', [`--uri=${config.mongoUri}`, `--archive=${archive}`, '--gzip'], { timeout: 300000 }, (err) => {
      if (err) {
        resolve({ ok: false, message: 'mongodump is not installed on this server (install MongoDB Database Tools). The rest of the app keeps working.' });
      } else resolve({ ok: true, message: 'done' });
    });
  });
}

/* ---------------- function / life events + setup wizard + search members ---------------- */
r.get('/function-requests', requireRole('pastor', 'admin', 'secretary'), asyncHandler(async (_req, res) => ok(res, await FunctionRequest.find().sort({ createdAt: -1 }).limit(200).lean())));

r.get('/setup-status', asyncHandler(async (_req, res) => {
  const [users, settings, events] = await Promise.all([User.countDocuments(), Settings.countDocuments(), Event.countDocuments()]);
  ok(res, { needsSetup: users === 0 && events === 0, users, settings });
}));

r.get('/birthdays', requireRole('pastor', 'admin', 'secretary', 'leader', 'media'), asyncHandler(async (_req, res) => {
  const now = new Date();
  const users = await User.find({ dob: { $ne: null }, status: { $in: ['member', 'leader', 'new'] } }).select('name dob cell').lean();
  const out: { name: string; cell: string; date: string; inDays: number; age?: number }[] = [];
  for (const u of users) {
    if (!u.dob) continue;
    let y = new Date(now.getFullYear(), u.dob.getMonth(), u.dob.getDate());
    if (y < new Date(now.getFullYear(), now.getMonth(), now.getDate())) y = new Date(now.getFullYear() + 1, u.dob.getMonth(), u.dob.getDate());
    const inDays = Math.round((y.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
    out.push({ name: u.name, cell: u.cell, date: y.toISOString().slice(0, 10), inDays, age: y.getFullYear() - new Date(u.dob).getFullYear() });
  }
  ok(res, out.sort((a, b) => a.inDays - b.inDays));
}));

export default r;
