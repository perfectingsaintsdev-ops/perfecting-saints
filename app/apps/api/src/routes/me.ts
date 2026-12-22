import { Router } from 'express';
import { z } from 'zod';
import {
  User, Family, Event, Rsvp, Notification, Group, PrayerRequest, Testimony, JournalEntry,
  ReadingPlan, PlanProgress, KidsCheckin, KidsClass, CareRequest, Thread, Attendance,
  VolunteerApplication, Roster, DataRequest, RefreshToken,
} from '../models.js';
import {
  asyncHandler, ok, bad, notFound, zErr, audit, publicUser, publicEvent, isValidId,
  hashPassword, checkPassword, validatePassword, issueTokens,
} from '../lib/util.js';
import { requireAuth } from '../middleware/auth.js';
import { notifyRole } from '../lib/push.js';

const r = Router();
r.use(requireAuth);

async function getFamily(user: any) {
  if (!user.familyId) return { members: [], children: [] };
  const f = await Family.findById(user.familyId).lean();
  return f ? { members: f.members ?? [], children: f.children ?? [] } : { members: [], children: [] };
}

/* ---------------- password ---------------- */
r.post('/me/password', asyncHandler(async (req, res) => {
  const parsed = z.object({ current: z.string().min(1, 'Enter your current password'), next: z.string().min(1, 'Enter a new password') }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const { current, next } = parsed.data;
  const user = await User.findById(req.user!._id).select('+passwordHash');
  if (!user?.passwordHash || !(await checkPassword(current, user.passwordHash))) throw bad('Your current password is not correct', { current: 'Not correct' });
  const problem = validatePassword(next) ?? (next === current ? 'Choose a different password' : null);
  if (problem) throw bad(problem, { next: problem });
  user.passwordHash = await hashPassword(next);
  user.mustChangePassword = false;
  await user.save();
  await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
  await audit(req, 'auth.password-change', 'User', String(user._id));
  const tokens = await issueTokens(req, res, user as never);
  ok(res, { user: publicUser(user.toObject()), accessToken: tokens.accessToken });
}));

/* ---------------- profile ---------------- */
r.get('/me', asyncHandler(async (req, res) => ok(res, { user: publicUser(req.user!.toObject()), family: await getFamily(req.user!) })));

r.patch('/me', asyncHandler(async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2).optional(),
    email: z.string().email().optional().or(z.literal('')),
    suburb: z.string().optional(),
    address: z.string().optional(),
    dob: z.string().optional(),
    gender: z.string().optional(),
    language: z.enum(['en', 'zu', 'ss', 'xh', 'st', 'af']).optional(),
    theme: z.enum(['light', 'dark']).optional(),
    ministries: z.array(z.string()).optional(),
    consent: z.object({ directory: z.boolean().optional(), photos: z.boolean().optional() }).optional(),
    notifyPrefs: z.object({
      events: z.boolean().optional(), announcements: z.boolean().optional(), devotional: z.boolean().optional(),
      birthdays: z.boolean().optional(), care: z.boolean().optional(), prayer: z.boolean().optional(),
    }).optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const patch: Record<string, unknown> = {};
  const d = parsed.data;
  if (d.name !== undefined) patch['name'] = d.name;
  if (d.email !== undefined) patch['email'] = d.email || undefined;
  if (d.suburb !== undefined) patch['suburb'] = d.suburb;
  if (d.address !== undefined) patch['address'] = d.address;
  if (d.gender !== undefined) patch['gender'] = d.gender;
  if (d.language) patch['language'] = d.language;
  if (d.theme) patch['theme'] = d.theme;
  if (d.dob) patch['dob'] = new Date(d.dob);
  if (d.ministries) patch['ministries'] = d.ministries;
  if (d.consent) {
    if (d.consent.directory !== undefined) patch['consent.directory'] = d.consent.directory;
    if (d.consent.photos !== undefined) patch['consent.photos'] = d.consent.photos;
  }
  if (d.notifyPrefs) for (const [k, v] of Object.entries(d.notifyPrefs)) if (v !== undefined) patch[`notifyPrefs.${k}`] = v;
  const user = await User.findByIdAndUpdate(req.user!._id, { $set: patch }, { new: true });
  ok(res, { user: publicUser(user!.toObject()) });
}));

r.post('/me/data-request', asyncHandler(async (req, res) => {
  const parsed = z.object({ type: z.enum(['export', 'delete', 'correct']), note: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const dueAt = new Date(Date.now() + 30 * 86400 * 1000);
  const doc = await DataRequest.create({ userId: req.user!._id, name: req.user!.name, email: req.user!.email, type: parsed.data.type, dueAt, note: parsed.data.note });
  await audit(req, `popia.${parsed.data.type}-request`, 'DataRequest', String(doc._id));
  ok(res, { ok: true, message: 'Your request has been logged. We will respond within 30 days.', id: String(doc._id) }, 201);
}));

/* ---------------- family & children ---------------- */
r.get('/me/family', asyncHandler(async (req, res) => ok(res, await getFamily(req.user!))));

r.post('/me/children', asyncHandler(async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2, "Please enter the child's name"),
    surname: z.string().trim().optional(),
    dob: z.string().optional(),
    allergies: z.string().optional(),
    photoOk: z.boolean().optional(),
    authorisedPickup: z.array(z.string()).optional(),
    classId: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  let familyId = req.user!.familyId;
  if (!familyId) {
    const f = await Family.create({ name: req.user!.name, members: [{ userId: req.user!._id, relation: 'self' }] });
    familyId = f._id;
    await User.updateOne({ _id: req.user!._id }, { $set: { familyId: f._id } });
  }
  const d = parsed.data;
  await Family.updateOne({ _id: familyId }, { $push: { children: { name: d.name, surname: d.surname, dob: d.dob ? new Date(d.dob) : undefined, allergies: d.allergies, photoOk: d.photoOk ?? false, authorisedPickup: d.authorisedPickup ?? [], classId: isValidId(d.classId) ? d.classId : undefined } } });
  ok(res, await getFamily({ familyId }), 201);
}));

r.delete('/me/children/:idx', asyncHandler(async (req, res) => {
  const f = req.user!.familyId ? await Family.findById(req.user!.familyId) : null;
  if (!f) throw notFound('Family not found');
  const idx = Number(req.params['idx']);
  if (!Number.isInteger(idx) || idx < 0 || idx >= f.children.length) throw bad('Child not found');
  f.children.splice(idx, 1);
  await f.save();
  ok(res, await getFamily(req.user!));
}));

/* ---------------- events & rsvp ---------------- */
r.get('/me/events', asyncHandler(async (req, res) => {
  const now = new Date();
  const events = await Event.find({ published: true, end: { $gte: now } }).sort({ start: 1 }).limit(60).lean();
  const mine = await Rsvp.find({ userId: req.user!._id, eventId: { $in: events.map((e) => e._id) } }).lean();
  const byEvent = new Map<string, { status: string; partySize: number }>(
    mine.map((m: any) => [String(m.eventId), { status: String(m.status), partySize: Number(m.partySize ?? 1) }]),
  );
  ok(res, events.map((e) => ({ ...publicEvent(e as never), myRsvp: byEvent.has(String(e._id)) ? { status: byEvent.get(String(e._id))!.status, partySize: byEvent.get(String(e._id))!.partySize } : null })));
}));

r.post('/events/:id/rsvp', asyncHandler(async (req, res) => {
  const parsed = z.object({ status: z.enum(['going', 'maybe', 'cancelled']).default('going'), partySize: z.coerce.number().int().min(1).max(20).default(1) }).safeParse(req.body ?? {});
  if (!parsed.success) throw zErr(parsed.error);
  const event = await Event.findById(req.params['id']);
  if (!event || !event.published) throw notFound('Event not found');
  if (!event.rsvpOpen) throw bad('RSVPs are closed for this event');
  if (parsed.data.status === 'cancelled') {
    await Rsvp.updateOne({ eventId: event._id, userId: req.user!._id }, { $set: { status: 'cancelled' } });
    return ok(res, { ok: true, status: 'cancelled' });
  }
  const going = await Rsvp.aggregate([{ $match: { eventId: event._id, status: { $in: ['going', 'checkedIn'] } } }, { $group: { _id: null, n: { $sum: '$partySize' } } }]);
  const count = going[0]?.n ?? 0;
  const existing = await Rsvp.findOne({ eventId: event._id, userId: req.user!._id });
  const others = existing && existing.status !== 'cancelled' ? existing.partySize : 0;
  const waiting = !!event.capacity && count - others + parsed.data.partySize > event.capacity && parsed.data.status !== 'maybe';
  const status = waiting ? 'waiting' : parsed.data.status;
  if (existing) { existing.status = status; existing.partySize = parsed.data.partySize; await existing.save(); }
  else await Rsvp.create({ eventId: event._id, userId: req.user!._id, partySize: parsed.data.partySize, status });
  ok(res, { ok: true, status, message: status === 'waiting' ? 'The event is full, so you are on the waiting list.' : 'Saved.' });
}));

/* ---------------- notifications ---------------- */
r.get('/me/notifications', asyncHandler(async (req, res) => {
  const list = await Notification.find({ userId: req.user!._id }).sort({ createdAt: -1 }).limit(60).lean();
  const unread = await Notification.countDocuments({ userId: req.user!._id, readAt: null });
  ok(res, { unread, items: list.map((n) => ({ id: String(n._id), type: n.type, title: n.title, body: n.body, link: n.link, readAt: n.readAt, at: n.createdAt })) });
}));
r.post('/me/notifications/read-all', asyncHandler(async (req, res) => {
  await Notification.updateMany({ userId: req.user!._id, readAt: null }, { $set: { readAt: new Date() } });
  ok(res, { ok: true });
}));
r.post('/me/notifications/:id/read', asyncHandler(async (req, res) => {
  await Notification.updateOne({ _id: req.params['id'], userId: req.user!._id }, { $set: { readAt: new Date() } });
  ok(res, { ok: true });
}));

/* ---------------- plans ---------------- */
r.get('/plans', asyncHandler(async (req, res) => {
  const plans = await ReadingPlan.find({ active: true }).select('title description days').lean();
  const prog = await PlanProgress.find({ userId: req.user!._id }).lean();
  ok(res, plans.map((p) => {
    const mine = prog.filter((x) => String(x.planId) === String(p._id) && x.done);
    return { id: String(p._id), title: p.title, description: p.description, days: p.days, done: mine.length, percent: p.days ? Math.round((mine.length / p.days) * 100) : 0, streak: mine[0]?.streak ?? 0 };
  }));
}));

r.get('/plans/:id', asyncHandler(async (req, res) => {
  const plan = await ReadingPlan.findById(req.params['id']).lean();
  if (!plan) throw notFound('Plan not found');
  const prog = await PlanProgress.find({ userId: req.user!._id, planId: plan._id }).lean();
  ok(res, { id: String(plan._id), title: plan.title, description: plan.description, days: plan.days, daysList: plan.daysList ?? [], progress: prog.map((x) => ({ day: x.day, done: x.done })) });
}));

r.get('/plans/:id/today', asyncHandler(async (req, res) => {
  const plan = await ReadingPlan.findById(req.params['id']).lean();
  if (!plan) throw notFound('Plan not found');
  const done = await PlanProgress.find({ userId: req.user!._id, planId: plan._id, done: true }).sort({ completedAt: -1 }).lean();
  const doneDays = new Set(done.map((x) => x.day));
  const next = (plan.daysList ?? []).find((d) => !doneDays.has(d.day)) ?? (plan.daysList ?? [])[0];
  ok(res, { plan: { id: String(plan._id), title: plan.title, days: plan.days }, today: next ?? null, doneDays: [...doneDays], streak: done[0]?.streak ?? 0 });
}));

r.post('/plans/:id/progress', asyncHandler(async (req, res) => {
  const parsed = z.object({ day: z.coerce.number().int().min(1), done: z.boolean().default(true), refs: z.array(z.string()).optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const plan = await ReadingPlan.findById(req.params['id']);
  if (!plan) throw notFound('Plan not found');
  const day = parsed.data.day;
  const prev = await PlanProgress.findOne({ userId: req.user!._id, planId: plan._id }).sort({ completedAt: -1 }).lean();
  const today = new Date().toISOString().slice(0, 10);
  let streak = prev?.streak ?? 0;
  if (parsed.data.done) {
    if (prev?.lastDate === today) streak = Math.max(streak, 1);
    else if (prev?.lastDate) {
      const d0 = new Date(prev.lastDate + 'T00:00:00Z').getTime();
      const diff = Math.round((new Date(today + 'T00:00:00Z').getTime() - d0) / 86400000);
      streak = diff === 1 ? streak + 1 : 1;
    } else streak = 1;
  }
  await PlanProgress.updateOne(
    { userId: req.user!._id, planId: plan._id, day },
    { $set: { done: parsed.data.done, streak, lastDate: today, completedAt: new Date() } },
    { upsert: true },
  );
  ok(res, { ok: true, day, done: parsed.data.done, streak });
}));

/* ---------------- journal ---------------- */
r.get('/me/journal', asyncHandler(async (req, res) => {
  const list = await JournalEntry.find({ userId: req.user!._id }).sort({ date: -1, createdAt: -1 }).limit(200).lean();
  ok(res, list.map((j) => ({ id: String(j._id), date: j.date, title: j.title, body: j.body, refs: j.refs, tags: j.tags, private: j.private })));
}));
r.post('/me/journal', asyncHandler(async (req, res) => {
  const parsed = z.object({ date: z.string().optional(), title: z.string().optional(), body: z.string().trim().min(1, 'Write something first'), refs: z.array(z.string()).optional(), tags: z.array(z.string()).optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const j = await JournalEntry.create({ userId: req.user!._id, date: d.date ?? new Date().toISOString().slice(0, 10), title: d.title ?? '', body: d.body, refs: d.refs ?? [], tags: d.tags ?? [], private: true });
  ok(res, { id: String(j._id), date: j.date, title: j.title, body: j.body, refs: j.refs, tags: j.tags }, 201);
}));
r.patch('/me/journal/:id', asyncHandler(async (req, res) => {
  const parsed = z.object({ title: z.string().optional(), body: z.string().optional(), refs: z.array(z.string()).optional(), tags: z.array(z.string()).optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const j = await JournalEntry.findOneAndUpdate({ _id: req.params['id'], userId: req.user!._id }, { $set: parsed.data }, { new: true });
  if (!j) throw notFound('Entry not found');
  ok(res, { id: String(j._id), date: j.date, title: j.title, body: j.body, refs: j.refs, tags: j.tags });
}));
r.delete('/me/journal/:id', asyncHandler(async (req, res) => {
  const j = await JournalEntry.findOneAndDelete({ _id: req.params['id'], userId: req.user!._id });
  if (!j) throw notFound('Entry not found');
  ok(res, { ok: true });
}));

/* ---------------- prayer, testimonies, groups ---------------- */
r.get('/prayer/wall', asyncHandler(async (req, res) => {
  const list = await PrayerRequest.find({ status: 'open', visibility: { $in: ['wall-named', 'wall-anon'] } }).sort({ createdAt: -1 }).limit(100).lean();
  ok(res, list.map((p) => ({ id: String(p._id), name: p.visibility === 'wall-anon' ? 'Anonymous' : p.name ?? 'Anonymous', text: p.text, topic: p.topic, prayedCount: p.prayedBy?.length ?? 0, prayedByMe: req.user ? p.prayedBy?.some((x) => String(x) === String(req.user!._id)) ?? false : false, at: p.createdAt })));
}));
r.post('/prayer', asyncHandler(async (req, res) => {
  const parsed = z.object({ text: z.string().trim().min(5, 'Please write your prayer request'), topic: z.string().optional(), visibility: z.enum(['private', 'wall-named', 'wall-anon']).default('wall-named'), anonymous: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const doc = await PrayerRequest.create({ userId: req.user!._id, name: d.anonymous ? undefined : req.user!.name, anonymous: d.anonymous ?? d.visibility === 'wall-anon', text: d.text, topic: d.topic ?? 'general', visibility: d.visibility, status: 'review' });
  await notifyRole('pastor', 'New prayer request', 'A member submitted a prayer request for review.', 'prayer', '/admin/prayer-mod');
  ok(res, { ok: true, message: 'Thank you. Our prayer team will pray for you.', id: String(doc._id) }, 201);
}));
r.post('/prayer/:id/pray', asyncHandler(async (req, res) => {
  const p = await PrayerRequest.findById(req.params['id']);
  if (!p || p.status !== 'open' || p.visibility === 'private') throw notFound('Prayer request not found');
  const already = p.prayedBy.some((x: unknown) => String(x) === String(req.user!._id));
  if (!already) { p.prayedBy.push(req.user!._id); await p.save(); }
  ok(res, { ok: true, prayedCount: p.prayedBy.length, prayedByMe: true });
}));

r.post('/testimonies', asyncHandler(async (req, res) => {
  const parsed = z.object({ title: z.string().trim().min(2, 'Please give your testimony a title'), body: z.string().trim().min(10, 'Please tell us a bit more'), consent: z.object({ name: z.boolean().optional(), photo: z.boolean().optional() }).optional(), anonymous: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const doc = await Testimony.create({ userId: req.user!._id, name: req.user!.name, anonymous: d.anonymous ?? false, title: d.title, body: d.body, consent: d.consent ?? { name: false, photo: false }, status: 'review' });
  ok(res, { ok: true, message: 'Praise God! Your testimony has been sent for review.', id: String(doc._id) }, 201);
}));

r.get('/groups', asyncHandler(async (_req, res) => {
  const list = await Group.find({ open: true }).select('name type description day time place capacity members').lean();
  ok(res, list.map((g) => ({ id: String(g._id), name: g.name, type: g.type, description: g.description, day: g.day, time: g.time, place: g.place, capacity: g.capacity, members: g.members?.length ?? 0 })));
}));
r.post('/groups/:id/join', asyncHandler(async (req, res) => {
  const g = await Group.findById(req.params['id']);
  if (!g || !g.open) throw notFound('Group not found');
  if (g.members.some((m: { userId?: unknown }) => String(m.userId) === String(req.user!._id))) return ok(res, { ok: true, status: 'member' });
  g.requests.push({ userId: req.user!._id, note: String(req.body?.note ?? ''), status: 'pending', at: new Date() } as never);
  await g.save();
  ok(res, { ok: true, status: 'requested', message: 'Your request was sent to the group leader.' });
}));

/* ---------------- community directory & threads ---------------- */
r.get('/me/directory', asyncHandler(async (req, res) => {
  const q = String(req.query['q'] ?? '').trim();
  const filter: Record<string, unknown> = { 'consent.directory': true, status: { $in: ['member', 'leader'] } };
  if (q) filter['name'] = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const list = await User.find(filter).select('name ministries suburb').limit(100).lean();
  ok(res, list.map((u) => ({ id: String(u._id), name: u.name, ministries: u.ministries ?? [], suburb: u.suburb ?? '' })));
}));

r.get('/threads', asyncHandler(async (req, res) => {
  const list = await Thread.find({ participants: req.user!._id }).sort({ updatedAt: -1 }).limit(50).lean();
  ok(res, list.map((t) => ({ id: String(t._id), subject: t.subject, participants: t.participants.map(String), last: t.messages?.[t.messages.length - 1]?.body ?? '', at: t.updatedAt })));
}));
r.post('/threads', asyncHandler(async (req, res) => {
  const parsed = z.object({ to: z.string(), subject: z.string().optional(), body: z.string().trim().min(1, 'Write a message') }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const other = await User.findById(parsed.data.to);
  if (!other) throw notFound('Member not found');
  const t = await Thread.create({ participants: [req.user!._id, other._id], subject: parsed.data.subject ?? '', messages: [{ from: req.user!._id, body: parsed.data.body }] });
  ok(res, { id: String(t._id) }, 201);
}));
r.get('/threads/:id', asyncHandler(async (req, res) => {
  const t = await Thread.findOne({ _id: req.params['id'], participants: req.user!._id }).lean();
  if (!t) throw notFound('Conversation not found');
  ok(res, { id: String(t._id), subject: t.subject, messages: t.messages.map((m: { from?: unknown; body?: string; at?: Date }) => ({ from: String(m.from), body: m.body, at: m.at })) });
}));
r.post('/threads/:id/messages', asyncHandler(async (req, res) => {
  const parsed = z.object({ body: z.string().trim().min(1, 'Write a message') }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const t = await Thread.findOneAndUpdate({ _id: req.params['id'], participants: req.user!._id }, { $push: { messages: { from: req.user!._id, body: parsed.data.body } } }, { new: true });
  if (!t) throw notFound('Conversation not found');
  ok(res, { ok: true });
}));

/* ---------------- serving, kids, card, care, push ---------------- */
r.get('/me/serving', asyncHandler(async (req, res) => {
  const [rosters, apps] = await Promise.all([
    Roster.find({ userId: req.user!._id }).sort({ date: 1 }).limit(30).lean(),
    VolunteerApplication.find({ userId: req.user!._id }).lean(),
  ]);
  ok(res, { rosters: rosters.map((x) => ({ id: String(x._id), team: x.team, date: x.date, status: x.status })), applications: apps.map((a) => ({ id: String(a._id), teams: a.teams, status: a.status })) });
}));

r.post('/volunteer', asyncHandler(async (req, res) => {
  const parsed = z.object({ teams: z.array(z.string()).default([]), availability: z.string().optional(), experience: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const doc = await VolunteerApplication.create({ userId: req.user!._id, name: req.user!.name, cell: req.user!.cell, email: req.user!.email, ...parsed.data });
  ok(res, { ok: true, id: String(doc._id) }, 201);
}));

r.post('/kids/checkin', asyncHandler(async (req, res) => {
  const parsed = z.object({ childName: z.string().trim().min(2, "Enter the child's name"), classId: z.string().optional(), serviceDate: z.string().optional(), allergies: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const d = parsed.data;
  const code = String(Math.floor(1000 + Math.random() * 9000));
  const cls = isValidId(d.classId) ? await KidsClass.findById(d.classId) : null;
  const checkin = await KidsCheckin.create({ serviceDate: d.serviceDate ? new Date(d.serviceDate) : new Date(), child: { name: d.childName, allergies: d.allergies }, parentId: req.user!._id, classId: cls?._id, code, by: req.user!._id });
  ok(res, { ok: true, code, id: String(checkin._id), className: cls?.name ?? 'Kids church', childName: d.childName }, 201);
}));

r.get('/kids/classes', asyncHandler(async (_req, res) => ok(res, await KidsClass.find().lean())));

r.get('/me/card', asyncHandler(async (req, res) => {
  const u = req.user!;
  ok(res, { name: u.name, cell: u.cell, memberSince: u.memberSince, role: u.role, status: u.status, code: 'PS-' + String(u._id).slice(-6).toUpperCase(), church: 'Perfecting Centre Church' });
}));

r.post('/push/subscribe', asyncHandler(async (req, res) => {
  const parsed = z.object({ endpoint: z.string().min(8), keys: z.object({ p256dh: z.string(), auth: z.string() }) }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  await User.updateOne({ _id: req.user!._id, 'pushSubs.endpoint': { $ne: parsed.data.endpoint } }, { $push: { pushSubs: { endpoint: parsed.data.endpoint, keys: parsed.data.keys, at: new Date() } } });
  ok(res, { ok: true });
}));
r.post('/push/unsubscribe', asyncHandler(async (req, res) => {
  const endpoint = String(req.body?.endpoint ?? '');
  if (endpoint) await User.updateOne({ _id: req.user!._id }, { $pull: { pushSubs: { endpoint } } });
  ok(res, { ok: true });
}));

r.get('/me/care', asyncHandler(async (req, res) => {
  const list = await CareRequest.find({ userId: req.user!._id }).sort({ createdAt: -1 }).lean();
  ok(res, list.map((c) => ({ id: String(c._id), type: c.type, message: c.message, status: c.status, urgency: c.urgency, at: c.createdAt, appointmentAt: c.appointmentAt })));
}));

r.post('/care-request', asyncHandler(async (req, res) => {
  const parsed = z.object({ type: z.string().optional(), message: z.string().trim().min(5, 'Please tell us how we can help'), contactVia: z.string().optional(), urgency: z.enum(['low', 'normal', 'high', 'urgent']).default('normal') }).safeParse(req.body);
  if (!parsed.success) throw zErr(parsed.error);
  const doc = await CareRequest.create({ userId: req.user!._id, type: parsed.data.type ?? 'general', message: parsed.data.message, contactVia: parsed.data.contactVia ?? 'phone', urgency: parsed.data.urgency });
  await notifyRole('pastor', 'Care request', `${req.user!.name} asked for care.`, 'care', '/admin/care-requests');
  await audit(req, 'member.care-request', 'CareRequest', String(doc._id));
  ok(res, { ok: true, message: 'Thank you. Our care team will contact you soon.', id: String(doc._id) }, 201);
}));

r.post('/me/attendance', asyncHandler(async (req, res) => {
  const parsed = z.object({ serviceId: z.string().optional(), date: z.string().optional() }).safeParse(req.body ?? {});
  if (!parsed.success) throw zErr(parsed.error);
  await Attendance.create({ serviceId: parsed.data.serviceId, date: parsed.data.date ? new Date(parsed.data.date) : new Date(), userId: req.user!._id, type: 'adult', by: req.user!._id });
  ok(res, { ok: true });
}));

export default r;
