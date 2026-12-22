import mongoose, { Schema, Types } from 'mongoose';

export type Role = 'pastor' | 'admin' | 'secretary' | 'treasurer' | 'leader' | 'media' | 'member' | 'visitor';
export const ROLES: Role[] = ['pastor', 'admin', 'secretary', 'treasurer', 'leader', 'media', 'member', 'visitor'];
export type UserStatus = 'visitor' | 'new' | 'member' | 'leader' | 'inactive';

const { model, models } = mongoose;
const opt = { timestamps: true } as const;
const t = (ref: string) => ({ type: Schema.Types.ObjectId, ref });
const ts = { type: Date, default: Date.now };

/* ---------------- User & Family ---------------- */
const pushSubSchema = new Schema(
  { endpoint: String, keys: { p256dh: String, auth: String }, at: { type: Date, default: Date.now } },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    cell: { type: String, required: true, unique: true, index: true },
    email: { type: String, lowercase: true, trim: true, index: true, sparse: true },
    passwordHash: { type: String, select: false },
    mustChangePassword: { type: Boolean, default: false },
    role: { type: String, enum: ROLES, default: 'member', index: true },
    status: { type: String, enum: ['visitor', 'new', 'member', 'leader', 'inactive'], default: 'new' },
    dob: Date,
    gender: String,
    suburb: String,
    address: String,
    memberSince: Date,
    baptismDate: Date,
    ministries: [String],
    groupIds: [t('Group')],
    familyId: t('Family'),
    invitedBy: String,
    consent: {
      privacyAt: Date,
      directory: { type: Boolean, default: false },
      photos: { type: Boolean, default: false },
    },
    pushSubs: [pushSubSchema],
    notifyPrefs: {
      events: { type: Boolean, default: true },
      announcements: { type: Boolean, default: true },
      devotional: { type: Boolean, default: true },
      birthdays: { type: Boolean, default: true },
      care: { type: Boolean, default: true },
      prayer: { type: Boolean, default: true },
    },
    language: { type: String, default: 'en' },
    twoFA: { enabled: { type: Boolean, default: false }, secret: { type: String, select: false } },
    theme: { type: String, default: 'light' },
    lastLoginAt: Date,
  },
  opt,
);
userSchema.index({ name: 'text', email: 'text' });

const familySchema = new Schema(
  {
    name: String,
    members: [{ userId: t('User'), relation: String }],
    children: [
      {
        name: String,
        surname: String,
        dob: Date,
        allergies: String,
        photoOk: { type: Boolean, default: false },
        classId: t('KidsClass'),
        authorisedPickup: [String],
      },
    ],
  },
  opt,
);

/* ---------------- Visitor ---------------- */
const visitorSchema = new Schema(
  {
    name: { type: String, required: true },
    cell: { type: String, required: true, index: true },
    email: String,
    area: String,
    source: String,
    stage: { type: String, enum: ['new', 'contacted', 'visited', 'joined'], default: 'new' },
    ownerId: t('User'),
    contacts: [
      {
        at: { type: Date, default: Date.now },
        how: String,
        outcome: String,
        notes: String,
        by: t('User'),
      },
    ],
    nextFollowUp: Date,
    convertedUserId: t('User'),
    notes: String,
  },
  opt,
);

/* ---------------- Events ---------------- */
const eventSchema = new Schema(
  {
    title: { type: String, required: true },
    slug: { type: String, required: true, unique: true, index: true },
    start: { type: Date, required: true },
    end: Date,
    place: String,
    description: String,
    category: { type: String, default: 'general' },
    image: String,
    capacity: Number,
    rsvpOpen: { type: Boolean, default: true },
    reminder: { type: Boolean, default: true },
    published: { type: Boolean, default: true },
    series: String,
  },
  opt,
);

const rsvpSchema = new Schema(
  {
    eventId: { ...t('Event'), required: true, index: true },
    userId: { ...t('User'), index: true },
    guest: { name: String, cell: String },
    partySize: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ['going', 'maybe', 'waiting', 'cancelled', 'checkedIn'],
      default: 'going',
    },
  },
  opt,
);

/* ---------------- Sermons ---------------- */
const sermonSchema = new Schema(
  {
    title: { type: String, required: true },
    date: { type: Date, required: true },
    preacher: String,
    series: String,
    videoUrl: String,
    audioUrl: String,
    notesPdf: String,
    scriptures: [String],
    summary: String,
    published: { type: Boolean, default: true },
    scheduledFor: Date,
  },
  opt,
);

const seriesSchema = new Schema({ title: { type: String, required: true }, image: String, description: String }, opt);

/* ---------------- Communications ---------------- */
const announcementSchema = new Schema(
  {
    title: { type: String, required: true },
    body: String, slug: { type: String, unique: true, index: true, sparse: true }, category: { type: String, default: 'general' },
    audience: { type: String, default: 'all' },
    channels: [String],
    sendAt: Date,
    sentAt: Date,
    stats: { sent: { type: Number, default: 0 }, opened: { type: Number, default: 0 } },
    urgent: { type: Boolean, default: false },
    pinned: { type: Boolean, default: false },
    by: t('User'),
  },
  opt,
);

const messageSchema = new Schema(
  {
    subject: { type: String, required: true },
    body: String,
    channel: { type: String, enum: ['email', 'push', 'whatsapp'], default: 'email' },
    audience: { type: String, default: 'all' },
    templateId: String,
    sendAt: Date,
    sentAt: Date,
    status: { type: String, enum: ['draft', 'scheduled', 'sent', 'failed'], default: 'draft' },
    stats: { sent: { type: Number, default: 0 }, skipped: { type: Number, default: 0 }, failed: { type: Number, default: 0 } },
    by: t('User'),
  },
  opt,
);

/* ---------------- Prayer, Testimony, Care ---------------- */
const prayerSchema = new Schema(
  {
    userId: t('User'),
    anonymous: Boolean,
    name: String,
    text: { type: String, required: true },
    topic: { type: String, default: 'general' },
    visibility: { type: String, enum: ['private', 'wall-named', 'wall-anon'], default: 'private' },
    status: { type: String, enum: ['review', 'open', 'answered', 'hidden'], default: 'review' },
    prayedBy: [t('User')],
    assignedTo: t('User'),
    answerNote: String,
  },
  opt,
);

const testimonySchema = new Schema(
  {
    userId: t('User'),
    anonymous: Boolean,
    name: String,
    title: { type: String, required: true },
    body: String,
    consent: { name: Boolean, photo: Boolean },
    status: { type: String, enum: ['review', 'published', 'hidden'], default: 'review' },
  },
  opt,
);

const careSchema = new Schema(
  {
    userId: t('User'),
    guest: { name: String, cell: String, email: String },
    type: { type: String, default: 'general' },
    message: { type: String, required: true },
    contactVia: { type: String, default: 'phone' },
    urgency: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
    assignedTo: t('User'),
    appointmentAt: Date,
    status: { type: String, enum: ['open', 'scheduled', 'closed'], default: 'open' },
    notes: [{ text: String, by: t('User'), at: { type: Date, default: Date.now } }],
  },
  opt,
);

/* ---------------- Groups ---------------- */
const groupSchema = new Schema(
  {
    name: { type: String, required: true },
    type: { type: String, default: 'group' },
    description: String,
    leaderId: t('User'),
    day: String,
    time: String,
    place: String,
    capacity: Number,
    open: { type: Boolean, default: true },
    members: [{ userId: t('User'), role: { type: String, default: 'member' }, joinedAt: { type: Date, default: Date.now } }],
    requests: [{ userId: t('User'), note: String, status: { type: String, default: 'pending' }, at: ts }],
    meetings: [{ date: Date, attended: [t('User')] }],
  },
  opt,
);

const volunteerSchema = new Schema(
  {
    userId: t('User'),
    name: String,
    cell: String,
    email: String,
    teams: [String],
    availability: String,
    experience: String,
    status: { type: String, enum: ['new', 'contacted', 'approved', 'declined'], default: 'new' },
    safetyCheck: { type: String, default: 'pending' },
    notes: String,
  },
  opt,
);

const rosterSchema = new Schema(
  {
    team: { type: String, required: true },
    date: { type: Date, required: true },
    userId: { ...t('User'), required: true },
    status: { type: String, enum: ['pending', 'confirmed', 'swap'], default: 'pending' },
    swapWith: t('User'),
    note: String,
  },
  opt,
);

/* ---------------- Attendance & Kids ---------------- */
const attendanceSchema = new Schema(
  {
    serviceId: String,
    date: { type: Date, required: true, index: true },
    userId: t('User'),
    visitorId: t('Visitor'),
    type: { type: String, enum: ['adult', 'child', 'visitor'], default: 'adult' },
    at: { type: Date, default: Date.now },
    by: t('User'),
    count: Number,
    label: String,
  },
  opt,
);

const kidsClassSchema = new Schema(
  { name: { type: String, required: true }, ages: String, room: String, teachers: [t('User')], ratio: Number },
  opt,
);

const kidsCheckinSchema = new Schema(
  {
    serviceDate: { type: Date, required: true, index: true },
    childRef: { type: Schema.Types.ObjectId },
    child: { name: String, surname: String, allergies: String, dob: Date },
    parentId: t('User'),
    classId: t('KidsClass'),
    code: { type: String, required: true, index: true },
    checkedInAt: { type: Date, default: Date.now },
    checkedOutAt: Date,
    notes: String,
    by: t('User'),
  },
  opt,
);

/* ---------------- Finance, Inbox, Media, Pages ---------------- */
const financeSchema = new Schema(
  {
    date: { type: Date, required: true, default: Date.now },
    type: { type: String, enum: ['income', 'expense'], required: true },
    category: { type: String, default: 'general' },
    amount: { type: Number, required: true },
    description: String,
    by: t('User'),
  },
  opt,
);

const inboxSchema = new Schema(
  {
    name: String,
    email: String,
    phone: String,
    subject: String,
    body: String,
    status: { type: String, enum: ['new', 'replied', 'archived'], default: 'new' },
    replies: [{ text: String, by: t('User'), at: { type: Date, default: Date.now } }],
    repliesCount: { type: Number, default: 0 },
  },
  opt,
);

const mediaSchema = new Schema(
  {
    album: { type: String, default: 'general' },
    url: String,
    thumbUrl: String,
    title: String,
    photoConsentOk: { type: Boolean, default: false },
    size: Number,
  },
  opt,
);

const pageSectionSchema = new Schema({ type: { type: String, default: 'text' }, visible: { type: Boolean, default: true }, data: Schema.Types.Mixed }, { _id: false });
const pageSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: String,
    sections: [pageSectionSchema],
    published: { type: Boolean, default: true },
  },
  opt,
);

/* ---------------- Settings ---------------- */
const settingsSchema = new Schema(
  {
    key: { type: String, unique: true, default: 'church' },
    church: {
      name: { type: String, default: 'Perfecting Centre Church' },
      pastor: { type: String, default: 'Pastor Sipho Dlamini' },
      phone: String,
      whatsapp: String,
      email: String,
      address: String,
      logo: String,
      colours: { ink: String, indigo: String, flame: String },
    },
    serviceTimes: [{ name: String, day: String, time: String, place: String }],
    bankDetails: { bank: String, account: String, branch: String, ref: String },
    languages: { type: [String], default: ['en', 'zu', 'ss', 'xh', 'st', 'af'] },
    privacy: { officer: String, email: String, retentionYears: { type: Number, default: 5 } },
    giving: { snapscanUrl: String, eftNote: String },
    social: { facebook: String, youtube: String, instagram: String, whatsapp: String },
  },
  opt,
);

/* ---------------- POPIA, audit, notifications ---------------- */
const dataRequestSchema = new Schema(
  {
    userId: t('User'),
    name: String,
    email: String,
    type: { type: String, enum: ['export', 'delete', 'correct'], required: true },
    receivedAt: { type: Date, default: Date.now },
    dueAt: Date,
    status: { type: String, enum: ['open', 'in-progress', 'done'], default: 'open' },
    note: String,
    completedAt: Date,
  },
  opt,
);

const auditSchema = new Schema(
  {
    at: { type: Date, default: Date.now, index: true },
    userId: t('User'),
    actorName: String,
    action: { type: String, required: true },
    targetType: String,
    targetId: String,
    ip: String,
    meta: Schema.Types.Mixed,
  },
  opt,
);

const notificationSchema = new Schema(
  {
    userId: { ...t('User'), index: true },
    type: { type: String, default: 'general' },
    title: { type: String, required: true },
    body: String,
    link: String,
    readAt: Date,
  },
  opt,
);

/* ---------------- Reading, Journal, Threads ---------------- */
const readingPlanSchema = new Schema(
  {
    title: { type: String, required: true },
    description: String,
    days: Number,
    daysList: [{ day: Number, refs: [String], title: String, verse: String, verseText: String }],
    active: { type: Boolean, default: true },
  },
  opt,
);

const planProgressSchema = new Schema(
  {
    userId: { ...t('User'), index: true },
    planId: { ...t('ReadingPlan'), index: true },
    day: Number,
    done: { type: Boolean, default: true },
    streak: { type: Number, default: 0 },
    lastDate: String,
    completedAt: { type: Date, default: Date.now },
  },
  opt,
);
planProgressSchema.index({ userId: 1, planId: 1, day: 1 }, { unique: true });

const journalSchema = new Schema(
  {
    userId: { ...t('User'), index: true },
    date: { type: String, required: true },
    title: String,
    body: { type: String, required: true },
    refs: [String],
    tags: [String],
    private: { type: Boolean, default: true },
  },
  opt,
);

const threadSchema = new Schema(
  {
    participants: [t('User')],
    subject: String,
    messages: [{ from: t('User'), body: String, at: { type: Date, default: Date.now }, readBy: [t('User')] }],
  },
  opt,
);

const refreshSchema = new Schema(
  {
    userId: { ...t('User'), index: true },
    tokenHash: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    replacedBy: String,
    ip: String,
    userAgent: String,
  },
  opt,
);
refreshSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const newsletterSchema = new Schema(
  { email: { type: String, required: true, unique: true }, name: String, at: { type: Date, default: Date.now } },
  opt,
);

const functionSchema = new Schema(
  {
    userId: t('User'),
    type: { type: String, enum: ['baptism', 'dedication', 'marriage', 'membership', 'funeral', 'other'], default: 'other' },
    name: String,
    cell: String,
    email: String,
    details: String,
    status: { type: String, enum: ['new', 'contacted', 'done'], default: 'new' },
  },
  opt,
);

/** Register (or reuse) a model and return it loosely typed so routes stay simple. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
// The whole API treats models as loosely typed documents; keeping any here
// avoids Mongoose's deep generic inference fighting the route code.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyModel = any;
function reg(name: string, schema: Schema): AnyModel {
return models[name] ?? model(name, schema);
}

export const User = reg('User', userSchema);
export const Family = reg('Family', familySchema);
export const Visitor = reg('Visitor', visitorSchema);
export const Event = reg('Event', eventSchema);
export const Rsvp = reg('Rsvp', rsvpSchema);
export const Sermon = reg('Sermon', sermonSchema);
export const Series = reg('Series', seriesSchema);
export const Announcement = reg('Announcement', announcementSchema);
export const Message = reg('Message', messageSchema);
export const PrayerRequest = reg('PrayerRequest', prayerSchema);
export const Testimony = reg('Testimony', testimonySchema);
export const CareRequest = reg('CareRequest', careSchema);
export const Group = reg('Group', groupSchema);
export const VolunteerApplication = reg('VolunteerApplication', volunteerSchema);
export const Roster = reg('Roster', rosterSchema);
export const Attendance = reg('Attendance', attendanceSchema);
export const KidsClass = reg('KidsClass', kidsClassSchema);
export const KidsCheckin = reg('KidsCheckin', kidsCheckinSchema);
export const FinanceRecord = reg('FinanceRecord', financeSchema);
export const InboxMessage = reg('InboxMessage', inboxSchema);
export const MediaItem = reg('MediaItem', mediaSchema);
export const Page = reg('Page', pageSchema);
export const Settings = reg('Settings', settingsSchema);
export const DataRequest = reg('DataRequest', dataRequestSchema);
export const AuditLog = reg('AuditLog', auditSchema);
export const Notification = reg('Notification', notificationSchema);
export const ReadingPlan = reg('ReadingPlan', readingPlanSchema);
export const PlanProgress = reg('PlanProgress', planProgressSchema);
export const JournalEntry = reg('JournalEntry', journalSchema);
export const Thread = reg('Thread', threadSchema);
export const RefreshToken = reg('RefreshToken', refreshSchema);
export const FunctionRequest = reg('FunctionRequest', functionSchema);

export const oid = (s: string | Types.ObjectId) => new Types.ObjectId(String(s));
export function isValidId(s: unknown): boolean {
  return typeof s === 'string' && Types.ObjectId.isValid(s);
}
