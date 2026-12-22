import { Router } from 'express';
import { z } from 'zod';
import {
  User, Visitor, Event, Sermon, Series, Announcement, Page, MediaItem, Roster, Group, KidsClass,
  FinanceRecord, Testimony, PrayerRequest, CareRequest, VolunteerApplication, InboxMessage, Rsvp,
  Attendance, KidsCheckin, Settings, Notification, ReadingPlan, FunctionRequest, JournalEntry, PlanProgress,
  AuditLog, Thread,
} from '../models.js';
import {
  asyncHandler, ok, bad, notFound, forbidden, zErr, audit, hashPassword, newTempPassword, normaliseCell, E164,
  publicUser, isValidId, BCRYPT_COST,
} from '../lib/util.js';
import { requireAuth, requireRole, isStaff, requireCareAccess } from '../middleware/auth.js';
import bcrypt from 'bcryptjs';
import { RefreshToken } from '../models.js';
import { sendMail, mailTemplate, escapeHtml } from '../lib/mail.js';
import { notifyUser } from '../lib/push.js';

const r = Router();
r.use(requireAuth);

const staff = requireRole('pastor', 'admin', 'secretary', 'treasurer', 'leader', 'media');
const managers = requireRole('pastor', 'admin');

function guardStaff(req: import('express').Request) {
  if (!isStaff(req.user?.role)) throw forbidden('Staff only');
}

/* simple helper: list with optional query filters and paging */
async function paged(model: any, filter: Record<string, unknown>, req: import('express').Request, sort: Record<string, 1 | -1> = { createdAt: -1 }) {
  const limit = Math.min(Number(req.query['limit'] ?? 50), 200);
  const skip = Math.max(Number(req.query['skip'] ?? 0), 0);
  const [items, total] = await Promise.all([
    model.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    model.countDocuments(filter),
  ]);
  return { items, total };
}

/* ---------------- Users ---------------- */
r.get('/users', staff, asyncHandler(async (req, res) => {
  const q = String(req.query['q'] ?? '').trim();
  const filter: Record<string, unknown> = {};
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter['$or'] = [{ name: rx }, { email: rx }, { cell: rx }];
  }
  if (req.query['role']) filter['role'] = req.query['role'];
  if (req.query['status']) filter['status'] = req.query['status'];
  const { items, total } = await paged(User, filter, req, { createdAt: -1 });
  ok(res, { total, items: items.map((u: Record<string, unknown>) => publicUser(u)) });
}));

r.get('/users/:id', staff, asyncHandler(async (req, res) => {
  const u = await User.findById(req.params['id']).lean();
  if (!u) throw notFound('Member not found');
  ok(res, publicUser(u as never));
}));

r.post('/users', managers, asyncHandler(async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2), cell: z.string().min(9), email: z.string().email().optional().or(z.literal('')),
    role: z.enum(['pastor', 'admin', 'secretary', 'treasurer', 'leader', 'media', 'member', 'visitor']).default('member'),
    status: z.enum(['visitor', 'new', 'member', 'leader', 'inactive']).default('member'),
    suburb: z.string().optional(), ministries: z.array(z.string()).optional(),
    dob: z.string().optional(), password: z.string().min(8).optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const cell = normaliseCell(d.cell);
  if (!E164.test(cell)) throw bad('Enter a valid cell number', { cell: 'Use a number like 082 000 0000' });
  if (await User.exists({ cell })) throw bad('A member with this cell number already exists', { cell: 'Already in use' });
  const tempPw = d.password ?? newTempPassword();
  const u = await User.create({
    name: d.name, cell, email: d.email ? d.email.toLowerCase() : undefined, role: d.role, status: d.status,
    suburb: d.suburb, ministries: d.ministries ?? [], dob: d.dob ? new Date(d.dob) : undefined,
    passwordHash: await hashPassword(tempPw), consent: { privacyAt: new Date(), directory: true, photos: false },
    memberSince: new Date(),
    mustChangePassword: true,
  });
  await audit(req, 'admin.user.create', 'User', String(u._id));
  ok(res, { user: publicUser(u.toObject()), tempPassword: d.password ? undefined : tempPw }, 201);
}));

r.patch('/users/:id', managers, asyncHandler(async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2).optional(), email: z.string().email().optional().or(z.literal('')),
    role: z.enum(['pastor', 'admin', 'secretary', 'treasurer', 'leader', 'media', 'member', 'visitor']).optional(),
    status: z.enum(['visitor', 'new', 'member', 'leader', 'inactive']).optional(),
    suburb: z.string().optional(), address: z.string().optional(), ministries: z.array(z.string()).optional(),
    dob: z.string().optional(), memberSince: z.string().optional(), baptismDate: z.string().optional(),
    consent: z.object({ directory: z.boolean().optional(), photos: z.boolean().optional() }).optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const patch: Record<string, unknown> = {};
  const d = parsed.data;
  for (const [k, v] of Object.entries(d)) if (v !== undefined && k !== 'consent') patch[k] = k.endsWith('At') || k === 'dob' || k === 'memberSince' || k === 'baptismDate' ? new Date(String(v)) : v;
  if (d.consent) for (const [k, v] of Object.entries(d.consent)) if (v !== undefined) patch[`consent.${k}`] = v;
  if (patch['email'] === '') patch['email'] = undefined;
  const u = await User.findByIdAndUpdate(req.params['id'], { $set: patch }, { new: true });
  if (!u) throw notFound('Member not found');
  await audit(req, 'admin.user.update', 'User', String(u._id), { fields: Object.keys(patch) });
  ok(res, publicUser(u.toObject()));
}));

r.post('/users/:id/reset-password', managers, asyncHandler(async (req, res) => {
  const u = await User.findById(req.params['id']);
  if (!u) throw notFound('Member not found');
  const temp = newTempPassword();
  u.passwordHash = await hashPassword(temp);
  u.mustChangePassword = true;
  await u.save();
  await RefreshToken.updateMany({ userId: u._id, revokedAt: null }, { revokedAt: new Date() });
  await audit(req, 'admin.user.reset-password', 'User', String(u._id));
  ok(res, { ok: true, tempPassword: temp });
}));

r.delete('/users/:id', requireRole('pastor', 'admin'), asyncHandler(async (req, res) => {
  if (String(req.params['id']) === String(req.user!._id)) throw bad('You cannot delete your own account');
  const u = await User.findById(req.params['id']);
  if (!u) throw notFound('Member not found');
  const snapshot = { name: u.name, cell: u.cell, email: u.email, role: u.role, status: u.status };
  await audit(req, 'admin.user.delete', 'User', String(u._id), { before: snapshot });
  // POPIA: remove personal rows, keep anonymised attendance counts
  await Attendance.updateMany({ userId: u._id }, { $unset: { userId: 1 }, $set: { type: 'visitor' } });
  await Promise.all([
    JournalEntry.deleteMany({ userId: u._id }),
    Notification.deleteMany({ userId: u._id }),
    PlanProgress.deleteMany({ userId: u._id }),
    Thread.deleteMany({ participants: u._id }),
    u.deleteOne(),
  ]);
  ok(res, { ok: true });
}));

/* ---------------- visitors ---------------- */
r.get('/visitors', staff, asyncHandler(async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.query['stage']) filter['stage'] = req.query['stage'];
  const { items, total } = await paged(Visitor, filter, req, { createdAt: -1 });
  ok(res, { total, items });
}));

r.post('/visitors', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2), cell: z.string().min(9), email: z.string().email().optional().or(z.literal('')),
    area: z.string().optional(), source: z.string().optional(), notes: z.string().optional(), nextFollowUp: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const v = await Visitor.create({ name: d.name, cell: normaliseCell(d.cell), email: d.email || undefined, area: d.area, source: d.source ?? 'office', notes: d.notes, nextFollowUp: d.nextFollowUp ? new Date(d.nextFollowUp) : undefined, ownerId: req.user!._id });
  await audit(req, 'admin.visitor.create', 'Visitor', String(v._id));
  ok(res, v, 201);
}));

r.get('/visitors/:id', staff, asyncHandler(async (req, res) => {
  const v = await Visitor.findById(req.params['id']).lean();
  if (!v) throw notFound('Visitor not found');
  ok(res, v);
}));

r.patch('/visitors/:id', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({
    name: z.string().optional(), cell: z.string().optional(), email: z.string().optional(), area: z.string().optional(),
    stage: z.enum(['new', 'contacted', 'visited', 'joined']).optional(), ownerId: z.string().optional(),
    nextFollowUp: z.string().optional(), notes: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const patch: Record<string, unknown> = { ...parsed.data };
  if (patch['cell']) patch['cell'] = normaliseCell(String(patch['cell']));
  if (patch['nextFollowUp']) patch['nextFollowUp'] = new Date(String(patch['nextFollowUp']));
  if (patch['email'] === '') patch['email'] = undefined;
  const v = await Visitor.findByIdAndUpdate(req.params['id'], { $set: patch }, { new: true });
  if (!v) throw notFound('Visitor not found');
  ok(res, v);
}));

r.post('/visitors/:id/contact', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ how: z.string().optional(), outcome: z.string().optional(), notes: z.string().optional() }).safeParse(req.body ?? {});
  if (!parsed.success) throw zErr(parsed.error);
  const v = await Visitor.findByIdAndUpdate(req.params['id'], { $push: { contacts: { at: new Date(), how: parsed.data.how ?? 'phone', outcome: parsed.data.outcome, notes: parsed.data.notes, by: req.user!._id } } }, { new: true });
  if (!v) throw notFound('Visitor not found');
  ok(res, v);
}));

r.delete('/visitors/:id', managers, asyncHandler(async (req, res) => {
  const v = await Visitor.findByIdAndDelete(req.params['id']);
  if (!v) throw notFound('Visitor not found');
  await audit(req, 'admin.visitor.delete', 'Visitor', String(v._id));
  ok(res, { ok: true });
}));

/* ---------------- events & rsvps ---------------- */
function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

r.get('/events', staff, asyncHandler(async (req, res) => {
  const { items, total } = await paged(Event, {}, req, { start: -1 });
  ok(res, { total, items });
}));

r.post('/events', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({
    title: z.string().trim().min(2, 'Give the event a title'), start: z.string(), end: z.string().optional(),
    place: z.string().optional(), description: z.string().optional(), category: z.string().optional(),
    image: z.string().optional(), capacity: z.coerce.number().int().min(0).optional(), rsvpOpen: z.boolean().optional(),
    published: z.boolean().optional(), series: z.string().optional(), reminder: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const slugBase = slugify(d.title) || 'event';
  let slug = slugBase; let i = 2;
  while (await Event.exists({ slug })) slug = `${slugBase}-${i++}`;
  const e = await Event.create({ ...d, slug, start: new Date(d.start), end: d.end ? new Date(d.end) : undefined });
  await audit(req, 'admin.event.create', 'Event', String(e._id));
  ok(res, e, 201);
}));

r.patch('/events/:id', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({
    title: z.string().optional(), start: z.string().optional(), end: z.string().optional(), place: z.string().optional(),
    description: z.string().optional(), category: z.string().optional(), image: z.string().optional(),
    capacity: z.coerce.number().int().min(0).optional(), rsvpOpen: z.boolean().optional(), published: z.boolean().optional(),
    series: z.string().optional(), reminder: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const patch: Record<string, unknown> = { ...parsed.data };
  if (patch['start']) patch['start'] = new Date(String(patch['start']));
  if (patch['end']) patch['end'] = new Date(String(patch['end']));
  const e = await Event.findByIdAndUpdate(req.params['id'], { $set: patch }, { new: true });
  if (!e) throw notFound('Event not found');
  ok(res, e);
}));

r.delete('/events/:id', managers, asyncHandler(async (req, res) => {
  const e = await Event.findByIdAndDelete(req.params['id']);
  if (!e) throw notFound('Event not found');
  await Rsvp.deleteMany({ eventId: e._id });
  ok(res, { ok: true });
}));

r.get('/events/:id/rsvps', staff, asyncHandler(async (req, res) => {
  const list = await Rsvp.find({ eventId: req.params['id'] }).populate('userId', 'name cell email').lean();
  ok(res, list.map((x) => ({ id: String(x._id), name: x.userId?.name ?? x.guest?.name, cell: x.userId?.cell ?? x.guest?.cell, partySize: x.partySize, status: x.status })));
}));

r.patch('/rsvps/:id', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ status: z.enum(['going', 'maybe', 'waiting', 'cancelled', 'checkedIn']).optional(), partySize: z.coerce.number().int().min(1).max(20).optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const x = await Rsvp.findByIdAndUpdate(req.params['id'], { $set: parsed.data }, { new: true });
  if (!x) throw notFound('RSVP not found');
  ok(res, x);
}));

/* ---------------- sermons & series ---------------- */
r.get('/sermons', staff, asyncHandler(async (req, res) => {
  const { items, total } = await paged(Sermon, {}, req, { date: -1 });
  ok(res, { total, items });
}));
r.post('/sermons', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({
    title: z.string().trim().min(2, 'Give the sermon a title'), date: z.string(), preacher: z.string().optional(),
    series: z.string().optional(), videoUrl: z.string().optional(), audioUrl: z.string().optional(),
    notesPdf: z.string().optional(), scriptures: z.array(z.string()).optional(), summary: z.string().optional(),
    published: z.boolean().optional(), scheduledFor: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const s = await Sermon.create({ ...d, date: new Date(d.date), scheduledFor: d.scheduledFor ? new Date(d.scheduledFor) : undefined });
  await audit(req, 'admin.sermon.create', 'Sermon', String(s._id));
  ok(res, s, 201);
}));
r.patch('/sermons/:id', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({
    title: z.string().optional(), date: z.string().optional(), preacher: z.string().optional(), series: z.string().optional(),
    videoUrl: z.string().optional(), audioUrl: z.string().optional(), notesPdf: z.string().optional(),
    scriptures: z.array(z.string()).optional(), summary: z.string().optional(), published: z.boolean().optional(),
    scheduledFor: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const patch: Record<string, unknown> = { ...parsed.data };
  if (patch['date']) patch['date'] = new Date(String(patch['date']));
  if (patch['scheduledFor']) patch['scheduledFor'] = new Date(String(patch['scheduledFor']));
  const s = await Sermon.findByIdAndUpdate(req.params['id'], { $set: patch }, { new: true });
  if (!s) throw notFound('Sermon not found');
  ok(res, s);
}));
r.delete('/sermons/:id', managers, asyncHandler(async (req, res) => {
  const s = await Sermon.findByIdAndDelete(req.params['id']);
  if (!s) throw notFound('Sermon not found');
  ok(res, { ok: true });
}));

r.get('/series', staff, asyncHandler(async (_req, res) => ok(res, await Series.find().lean())));
r.post('/series', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ title: z.string().min(2), image: z.string().optional(), description: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  ok(res, await Series.create(parsed.data), 201);
}));
r.delete('/series/:id', managers, asyncHandler(async (req, res) => { await Series.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

/* ---------------- announcements, pages, media ---------------- */
r.get('/announcements', staff, asyncHandler(async (req, res) => ok(res, (await paged(Announcement, {}, req)).items)));
r.post('/announcements', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({
    title: z.string().min(2, 'Give it a title'), body: z.string().optional(), category: z.string().optional(),
    audience: z.string().optional(), channels: z.array(z.string()).optional(), sendAt: z.string().optional(),
    urgent: z.boolean().optional(), pinned: z.boolean().optional(), sendNow: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const slugBase = slugify(d.title) || 'notice';
  let slug = slugBase; let i = 2;
  while (await Announcement.exists({ slug })) slug = `${slugBase}-${i++}`;
  const a = await Announcement.create({ title: d.title, body: d.body, category: d.category ?? 'general', audience: d.audience ?? 'all', channels: d.channels ?? ['push'], sendAt: d.sendAt ? new Date(d.sendAt) : new Date(), urgent: d.urgent, pinned: d.pinned, slug, by: req.user!._id });
  if (d.sendNow) {
    a.sentAt = new Date();
    await a.save();
    const users = await User.find({ status: { $in: ['member', 'leader', 'new'] }, 'notifyPrefs.announcements': true }).select('_id').lean();
    for (const u of users) await notifyUser(u._id as never, a.title, a.body ?? '', 'announcement', '/app/notifications');
    a.stats.sent = users.length;
    await a.save();
  }
  await audit(req, 'admin.announcement.create', 'Announcement', String(a._id));
  ok(res, a, 201);
}));
r.delete('/announcements/:id', managers, asyncHandler(async (req, res) => { await Announcement.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

r.get('/pages', staff, asyncHandler(async (_req, res) => ok(res, await Page.find().lean())));
r.post('/pages', managers, asyncHandler(async (req, res) => {
  const parsed = z.object({ slug: z.string().min(2), title: z.string().optional(), sections: z.array(z.any()).optional(), published: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const p = await Page.findOneAndUpdate({ slug: parsed.data.slug }, { $set: parsed.data }, { upsert: true, new: true });
  ok(res, p, 201);
}));
r.patch('/pages/:id', managers, asyncHandler(async (req, res) => {
  const p = await Page.findByIdAndUpdate(req.params['id'], { $set: req.body ?? {} }, { new: true });
  if (!p) throw notFound('Page not found');
  ok(res, p);
}));
r.delete('/pages/:id', managers, asyncHandler(async (req, res) => { await Page.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

r.get('/media', staff, asyncHandler(async (req, res) => ok(res, (await paged(MediaItem, {}, req, { createdAt: -1 })).items)));
r.post('/media', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ album: z.string().optional(), url: z.string().min(4), thumbUrl: z.string().optional(), title: z.string().optional(), photoConsentOk: z.boolean().optional(), size: z.number().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  ok(res, await MediaItem.create(parsed.data), 201);
}));
r.patch('/media/:id', staff, asyncHandler(async (req, res) => {
  const m = await MediaItem.findByIdAndUpdate(req.params['id'], { $set: req.body ?? {} }, { new: true });
  if (!m) throw notFound('Media not found');
  ok(res, m);
}));
r.delete('/media/:id', staff, asyncHandler(async (req, res) => { await MediaItem.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

/* ---------------- groups ---------------- */
r.get('/groups', staff, asyncHandler(async (req, res) => {
  const { items, total } = await paged(Group, {}, req, { createdAt: 1 });
  ok(res, { total, items });
}));
r.post('/groups', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ name: z.string().min(2), type: z.string().optional(), description: z.string().optional(), leaderId: z.string().optional(), day: z.string().optional(), time: z.string().optional(), place: z.string().optional(), capacity: z.coerce.number().optional(), open: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const g = await Group.create(parsed.data);
  await audit(req, 'admin.group.create', 'Group', String(g._id));
  ok(res, g, 201);
}));
r.get('/groups/:id', staff, asyncHandler(async (req, res) => {
  const g = await Group.findById(req.params['id']).populate('members.userId', 'name cell').populate('requests.userId', 'name cell').lean();
  if (!g) throw notFound('Group not found');
  ok(res, g);
}));
r.patch('/groups/:id', staff, asyncHandler(async (req, res) => {
  const g = await Group.findByIdAndUpdate(req.params['id'], { $set: req.body ?? {} }, { new: true });
  if (!g) throw notFound('Group not found');
  ok(res, g);
}));
r.post('/groups/:id/requests/:userId', staff, asyncHandler(async (req, res) => {
  const approve = req.body?.approve === true;
  const g = await Group.findById(req.params['id']);
  if (!g) throw notFound('Group not found');
  g.requests = g.requests.map((x: { userId?: unknown; status?: string }) => String(x.userId) === String(req.params['userId']) ? Object.assign(x, { status: approve ? 'approved' : 'declined' }) : x) as never;
  if (approve && !g.members.some((m: { userId?: unknown }) => String(m.userId) === String(req.params['userId']))) g.members.push({ userId: req.params['userId'], role: 'member', joinedAt: new Date() } as never);
  await g.save();
  ok(res, g);
}));
r.delete('/groups/:id', managers, asyncHandler(async (req, res) => { await Group.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

/* ---------------- kids ---------------- */
r.get('/kids-classes', staff, asyncHandler(async (_req, res) => {
  const classes = await KidsClass.find().lean();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const counts = await KidsCheckin.aggregate([{ $match: { serviceDate: { $gte: today }, checkedOutAt: null } }, { $group: { _id: '$classId', n: { $sum: 1 } } }]);
  const map = new Map(counts.map((c) => [String(c._id), c.n]));
  ok(res, classes.map((c) => ({ ...c, id: String(c._id), present: map.get(String(c._id)) ?? 0 })));
}));
r.post('/kids-classes', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ name: z.string().min(2), ages: z.string().optional(), room: z.string().optional(), ratio: z.coerce.number().optional(), teachers: z.array(z.string()).optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  ok(res, await KidsClass.create(parsed.data), 201);
}));
r.patch('/kids-classes/:id', staff, asyncHandler(async (req, res) => {
  const c = await KidsClass.findByIdAndUpdate(req.params['id'], { $set: req.body ?? {} }, { new: true });
  if (!c) throw notFound('Class not found');
  ok(res, c);
}));
r.delete('/kids-classes/:id', managers, asyncHandler(async (req, res) => { await KidsClass.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

r.get('/kids/checkins', staff, asyncHandler(async (req, res) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const list = await KidsCheckin.find({ serviceDate: { $gte: today } }).sort({ checkedInAt: -1 }).populate('classId', 'name').lean();
  ok(res, list.map((k) => ({ id: String(k._id), childName: k.child?.name, surname: k.child?.surname, allergies: k.child?.allergies, code: k.code, classId: String(k.classId ?? ''), className: (k.classId as { name?: string } | null)?.name ?? '', checkedInAt: k.checkedInAt, checkedOutAt: k.checkedOutAt })));
}));

r.post('/kids/checkin', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ childName: z.string().min(2, "Enter the child's name"), surname: z.string().optional(), allergies: z.string().optional(), classId: z.string().optional(), parentId: z.string().optional(), serviceDate: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const code = String(Math.floor(1000 + Math.random() * 9000));
  const cls = isValidId(d.classId) ? await KidsClass.findById(d.classId) : null;
  if (cls) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const present = await KidsCheckin.countDocuments({ classId: cls._id, serviceDate: { $gte: today }, checkedOutAt: null });
    if (cls.ratio && present >= cls.ratio) {
      // ratio warning is a warning only; still allow check-in
    }
  }
  const k = await KidsCheckin.create({ serviceDate: d.serviceDate ? new Date(d.serviceDate) : new Date(), child: { name: d.childName, surname: d.surname, allergies: d.allergies }, parentId: d.parentId, classId: cls?._id, code, by: req.user!._id });
  ok(res, { ok: true, id: String(k._id), code, className: cls?.name ?? 'Kids church', childName: d.childName }, 201);
}));

r.post('/kids/checkout', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ code: z.string().min(3, 'Enter the child\'s code'), id: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const q: Record<string, unknown> = { code: parsed.data.code.trim(), checkedOutAt: null };
  if (parsed.data.id) q['_id'] = String(parsed.data.id);
  const k = await KidsCheckin.findOneAndUpdate(q, { $set: { checkedOutAt: new Date() } }, { new: true });
// (req.params.id can be string[] in Express 5 types)
  if (!k) throw notFound('That code does not match a child who is still checked in');
  ok(res, { ok: true, childName: k.child?.name, checkedOutAt: k.checkedOutAt });
}));

/* ---------------- finance ---------------- */
r.get('/finance', requireRole('pastor', 'admin', 'treasurer'), asyncHandler(async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.query['type']) filter['type'] = req.query['type'];
  const { items, total } = await paged(FinanceRecord, filter, req, { date: -1 });
  const [sums] = await FinanceRecord.aggregate([
    { $match: filter },
    { $group: { _id: '$type', total: { $sum: '$amount' } } },
  ]);
  const income = (await FinanceRecord.aggregate([{ $match: { ...filter, type: 'income' } }, { $group: { _id: null, t: { $sum: '$amount' } } }]))[0]?.t ?? 0;
  const expense = (await FinanceRecord.aggregate([{ $match: { ...filter, type: 'expense' } }, { $group: { _id: null, t: { $sum: '$amount' } } }]))[0]?.t ?? 0;
  ok(res, { total, income, expense, balance: income - expense, items });
}));
r.post('/finance', requireRole('pastor', 'admin', 'treasurer'), asyncHandler(async (req, res) => {
  const parsed = z.object({ date: z.string().optional(), type: z.enum(['income', 'expense']), category: z.string().optional(), amount: z.coerce.number().positive('Enter an amount'), description: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const f = await FinanceRecord.create({ date: d.date ? new Date(d.date) : new Date(), type: d.type, category: d.category ?? 'general', amount: d.amount, description: d.description, by: req.user!._id });
  await audit(req, 'admin.finance.create', 'FinanceRecord', String(f._id), { type: d.type, amount: d.amount });
  ok(res, f, 201);
}));
r.delete('/finance/:id', requireRole('pastor', 'admin', 'treasurer'), asyncHandler(async (req, res) => {
  await FinanceRecord.findByIdAndDelete(req.params['id']);
  await audit(req, 'admin.finance.delete', 'FinanceRecord', String(req.params['id']));
  ok(res, { ok: true });
}));

/* ---------------- prayer moderation ---------------- */
r.get('/prayer', staff, asyncHandler(async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.query['status']) filter['status'] = req.query['status'];
  const { items, total } = await paged(PrayerRequest, filter, req, { createdAt: -1 });
  ok(res, { total, items });
}));
r.patch('/prayer/:id', requireCareAccess, asyncHandler(async (req, res) => {
  const parsed = z.object({ status: z.enum(['review', 'open', 'answered', 'hidden']).optional(), answerNote: z.string().optional(), visibility: z.enum(['private', 'wall-named', 'wall-anon']).optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const p = await PrayerRequest.findByIdAndUpdate(req.params['id'], { $set: parsed.data }, { new: true });
  if (!p) throw notFound('Prayer request not found');
  await audit(req, 'admin.prayer.update', 'PrayerRequest', String(p._id), parsed.data as never);
  ok(res, p);
}));
r.delete('/prayer/:id', managers, asyncHandler(async (req, res) => { await PrayerRequest.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

/* ---------------- testimonies moderation ---------------- */
r.get('/testimonies', staff, asyncHandler(async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.query['status']) filter['status'] = req.query['status'];
  const { items, total } = await paged(Testimony, filter, req, { createdAt: -1 });
  ok(res, { total, items });
}));
r.patch('/testimonies/:id', requireRole('pastor', 'admin', 'leader', 'media', 'secretary'), asyncHandler(async (req, res) => {
  const parsed = z.object({ status: z.enum(['review', 'published', 'hidden']).optional(), title: z.string().optional(), body: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const t = await Testimony.findByIdAndUpdate(req.params['id'], { $set: parsed.data }, { new: true });
  if (!t) throw notFound('Testimony not found');
  await audit(req, 'admin.testimony.update', 'Testimony', String(t._id), parsed.data as never);
  ok(res, t);
}));
r.delete('/testimonies/:id', managers, asyncHandler(async (req, res) => { await Testimony.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

/* ---------------- care requests (pastor + care team only, audited) ---------------- */
r.get('/care', requireCareAccess, asyncHandler(async (req, res) => {
  const filter: Record<string, unknown> = {};
  if (req.query['status']) filter['status'] = req.query['status'];
  const { items, total } = await paged(CareRequest, filter, req, { createdAt: -1 });
  await audit(req, 'read.care-requests', 'CareRequest', undefined, { count: items.length });
  ok(res, { total, items });
}));
r.get('/care/:id', requireCareAccess, asyncHandler(async (req, res) => {
  const c = await CareRequest.findById(req.params['id']).lean();
  if (!c) throw notFound('Care request not found');
  await audit(req, 'read.care-request', 'CareRequest', String(req.params['id']));
  ok(res, c);
}));
r.patch('/care/:id', requireCareAccess, asyncHandler(async (req, res) => {
  const parsed = z.object({ status: z.enum(['open', 'scheduled', 'closed']).optional(), assignedTo: z.string().optional(), appointmentAt: z.string().optional(), urgency: z.enum(['low', 'normal', 'high', 'urgent']).optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const patch: Record<string, unknown> = { ...parsed.data };
  if (patch['appointmentAt']) patch['appointmentAt'] = new Date(String(patch['appointmentAt']));
  const c = await CareRequest.findByIdAndUpdate(req.params['id'], { $set: patch }, { new: true });
  if (!c) throw notFound('Care request not found');
  await audit(req, 'admin.care.update', 'CareRequest', String(c._id));
  ok(res, c);
}));
r.post('/care/:id/notes', requireCareAccess, asyncHandler(async (req, res) => {
  const text = String(req.body?.text ?? '').trim();
  if (!text) throw bad('Write a note first');
  const c = await CareRequest.findByIdAndUpdate(req.params['id'], { $push: { notes: { text, by: req.user!._id, at: new Date() } } }, { new: true });
  if (!c) throw notFound('Care request not found');
  await audit(req, 'admin.care.note', 'CareRequest', String(c._id));
  ok(res, c);
}));

/* ---------------- volunteers, rosters ---------------- */
r.get('/volunteers', staff, asyncHandler(async (req, res) => ok(res, (await paged(VolunteerApplication, {}, req)).items)));
r.patch('/volunteers/:id', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ status: z.enum(['new', 'contacted', 'approved', 'declined']).optional(), safetyCheck: z.string().optional(), notes: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const v = await VolunteerApplication.findByIdAndUpdate(req.params['id'], { $set: parsed.data }, { new: true });
  if (!v) throw notFound('Application not found');
  ok(res, v);
}));

r.get('/rosters', staff, asyncHandler(async (req, res) => {
  const list = await Roster.find().sort({ date: 1 }).limit(200).populate('userId', 'name cell').lean();
  ok(res, list.map((x) => ({ id: String(x._id), team: x.team, date: x.date, userId: String(x.userId?._id ?? x.userId), name: (x.userId as { name?: string } | null)?.name ?? '', status: x.status, note: x.note })));
}));
r.post('/rosters', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ team: z.string().min(2), date: z.string(), userId: z.string(), note: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const x = await Roster.create({ team: parsed.data.team, date: new Date(parsed.data.date), userId: parsed.data.userId, note: parsed.data.note });
  await notifyUser(parsed.data.userId, 'You are on the roster', `${parsed.data.team} on ${new Date(parsed.data.date).toDateString()}`, 'roster', '/app/my-serving');
  ok(res, x, 201);
}));
r.patch('/rosters/:id', staff, asyncHandler(async (req, res) => {
  const x = await Roster.findByIdAndUpdate(req.params['id'], { $set: req.body ?? {} }, { new: true });
  if (!x) throw notFound('Roster entry not found');
  ok(res, x);
}));
r.delete('/rosters/:id', staff, asyncHandler(async (req, res) => { await Roster.findByIdAndDelete(req.params['id']); ok(res, { ok: true }); }));

/* ---------------- inbox ---------------- */
r.get('/inbox', staff, asyncHandler(async (req, res) => ok(res, (await paged(InboxMessage, {}, req)).items)));
r.patch('/inbox/:id', staff, asyncHandler(async (req, res) => {
  const m = await InboxMessage.findByIdAndUpdate(req.params['id'], { $set: req.body ?? {} }, { new: true });
  if (!m) throw notFound('Message not found');
  ok(res, m);
}));
r.post('/inbox/:id/reply', staff, asyncHandler(async (req, res) => {
  const text = String(req.body?.text ?? '').trim();
  if (!text) throw bad('Write a reply first');
  const m = await InboxMessage.findById(req.params['id']);
  if (!m) throw notFound('Message not found');
  if (m.email) {
    await sendMail({ to: m.email, subject: `Re: ${m.subject ?? 'your message'}`, text, html: mailTemplate(`Re: ${escapeHtml(m.subject ?? '')}`, `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`) });
  }
  m.replies.push({ text, by: req.user!._id, at: new Date() } as never);
  m.repliesCount = m.replies.length;
  m.status = 'replied';
  await m.save();
  ok(res, m);
}));

/* ---------------- attendance ---------------- */
r.get('/attendance', staff, asyncHandler(async (req, res) => {
  const from = req.query['from'] ? new Date(String(req.query['from'])) : new Date(Date.now() - 60 * 86400 * 1000);
  const rows = await Attendance.aggregate([
    { $match: { date: { $gte: from } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } }, adults: { $sum: { $cond: [{ $eq: ['$type', 'adult'] }, { $ifNull: ['$count', 1] }, 0] } }, children: { $sum: { $cond: [{ $eq: ['$type', 'child'] }, 1, 0] } }, visitors: { $sum: { $cond: [{ $eq: ['$type', 'visitor'] }, 1, 0] } } } },
    { $sort: { _id: -1 } },
  ]);
  ok(res, rows.map((x) => ({ date: x._id, adults: x.adults, children: x.children, visitors: x.visitors, total: x.adults + x.children + x.visitors })));
}));
r.post('/attendance', staff, asyncHandler(async (req, res) => {
  const parsed = z.object({ serviceId: z.string().optional(), date: z.string().optional(), type: z.enum(['adult', 'child', 'visitor']).default('adult'), userId: z.string().optional(), visitorId: z.string().optional(), count: z.coerce.number().int().min(1).optional(), label: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const a = await Attendance.create({ ...parsed.data, date: parsed.data.date ? new Date(parsed.data.date) : new Date(), by: req.user!._id });
  ok(res, a, 201);
}));

/* ---------------- settings ---------------- */
r.get('/settings', staff, asyncHandler(async (_req, res) => {
  const s = (await Settings.findOne({ key: 'church' }).lean()) ?? { key: 'church' };
  ok(res, s);
}));
r.patch('/settings', requireRole('pastor', 'admin'), asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const s = await Settings.findOneAndUpdate({ key: 'church' }, { $set: body }, { upsert: true, new: true });
  await audit(req, 'admin.settings.update', 'Settings', String(s._id), { fields: Object.keys(body) });
  ok(res, s);
}));

/* ---------------- function / life-event requests ---------------- */
r.get('/requests', staff, asyncHandler(async (_req, res) => ok(res, await FunctionRequest.find().sort({ createdAt: -1 }).limit(200).lean())));
r.patch('/requests/:id', staff, asyncHandler(async (req, res) => {
  const f = await FunctionRequest.findByIdAndUpdate(req.params['id'], { $set: { status: req.body?.status ?? 'contacted' } }, { new: true });
  if (!f) throw notFound('Request not found');
  ok(res, f);
}));

/* ---------------- reading plans admin ---------------- */
r.get('/plans', staff, asyncHandler(async (_req, res) => ok(res, await ReadingPlan.find().lean())));
r.post('/plans', managers, asyncHandler(async (req, res) => {
  const parsed = z.object({ title: z.string().min(2), description: z.string().optional(), days: z.coerce.number().int().min(1), daysList: z.array(z.any()).optional(), active: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  ok(res, await ReadingPlan.create(parsed.data), 201);
}));

export default r;
