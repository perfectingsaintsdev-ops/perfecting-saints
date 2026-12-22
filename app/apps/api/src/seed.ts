import { connectDb, disconnectDb } from './db.js';
import {
  User, Event, Sermon, Series, Group, KidsClass, ReadingPlan, Settings, MediaItem, Page,
  Announcement, PrayerRequest, Testimony, Visitor, FinanceRecord, VolunteerApplication, Roster,
  Sermon as _S, CareRequest, InboxMessage,
} from './models.js';
import { hashPassword, normaliseCell } from './lib/util.js';

const cell = (n: number) => `+278200000${String(n).padStart(2, '0')}`;

async function upsert(model: any, filter: Record<string, unknown>, doc: Record<string, unknown>) {
  return model.findOneAndUpdate(filter, { $setOnInsert: doc }, { upsert: true, new: true, setDefaultsOnInsert: true });
}

async function seed() {
  await connectDb();
  console.log('Seeding Perfecting Centre Church sample data...');

  /* settings */
  await upsert(Settings, { key: 'church' }, {
    key: 'church',
    church: {
      name: 'Perfecting Centre Church',
      pastor: 'Pastor Sipho Dlamini',
      phone: '+27 21 555 0100',
      whatsapp: '+27820000000',
      email: 'hello@perfectingsaints.org',
      address: 'Geneva Rd, South Hills, Johannesburg, 2197',
    },
    serviceTimes: [
      { name: 'Sunday Service', day: 'Sunday', time: '09:00', place: 'Main sanctuary' },
      { name: 'Youth Service', day: 'Friday', time: '18:30', place: 'Youth hall' },
      { name: 'Prayer Meeting', day: 'Wednesday', time: '18:00', place: 'Main sanctuary' },
    ],
    bankDetails: { bank: 'FNB', account: '12345678901', branch: '250655', ref: 'Your name' },
    languages: ['en', 'zu', 'ss', 'xh', 'st', 'af'],
    privacy: { officer: 'Naledi Khumalo', email: 'privacy@perfectingsaints.org', retentionYears: 5 },
  });

  /* staff & members — names from the designs */
  const people: { name: string; cell: string; email: string; role: string; status: string; ministries?: string[]; directory?: boolean; dob?: string; suburb?: string; password: string; gender?: string }[] = [
    { name: 'Sipho Dlamini', cell: cell(1), email: 'pastor@perfectingsaints.org', role: 'pastor', status: 'leader', ministries: ['Pastoral'], directory: true, dob: '1975-03-14', suburb: 'Rondebosch', password: 'Pastor#2026', gender: 'male' },
    { name: 'Naledi Khumalo', cell: cell(2), email: 'admin@perfectingsaints.org', role: 'admin', status: 'leader', ministries: ['Office', 'Youth'], directory: true, dob: '1986-06-02', suburb: 'Claremont', password: 'Admin#2026', gender: 'female' },
    { name: 'Pieter van Wyk', cell: cell(3), email: 'treasury@perfectingsaints.org', role: 'treasurer', status: 'leader', ministries: ['Media team', 'Finance'], directory: true, dob: '1980-11-21', suburb: 'Bellville', password: 'Treasury#2026', gender: 'male' },
    { name: 'Thandi Dlamini', cell: cell(4), email: 'thandi@example.com', role: 'member', status: 'member', ministries: ["Women's ministry"], directory: true, dob: '1990-01-22', suburb: 'Khayelitsha', password: 'Member#2026', gender: 'female' },
    { name: 'Sipho Nkosi', cell: cell(5), email: 'sipho@example.com', role: 'member', status: 'member', ministries: ['Ushers'], directory: true, dob: '1988-09-05', suburb: 'Mitchells Plain', password: 'Member#2026', gender: 'male' },
    { name: 'Lerato Molefe', cell: cell(6), email: 'lerato@example.com', role: 'leader', status: 'leader', ministries: ['Choir', 'Youth'], directory: true, dob: '1994-12-30', suburb: 'Athlone', password: 'Member#2026', gender: 'female' },
    { name: 'Mandla Mokoena', cell: cell(7), email: 'mandla@example.com', role: 'secretary', status: 'leader', ministries: ['Office'], directory: true, dob: '1991-04-18', suburb: 'Goodwood', password: 'Member#2026', gender: 'male' },
    { name: 'Zanele Ndlovu', cell: cell(8), email: 'zanele@example.com', role: 'member', status: 'member', ministries: ['Kids church'], directory: false, dob: '1993-07-11', suburb: 'Parow', password: 'Member#2026', gender: 'female' },
  ];
  const userIds: Record<string, unknown> = {};
  for (const p of people) {
    const passwordHash = await hashPassword(p.password);
    const u = await upsert(User, { cell: normaliseCell(p.cell) }, {
      name: p.name, cell: normaliseCell(p.cell), email: p.email, passwordHash, role: p.role, status: p.status,
      ministries: p.ministries ?? [], suburb: p.suburb, gender: p.gender, dob: p.dob ? new Date(p.dob) : undefined,
      memberSince: new Date(2024, 0, 15), consent: { privacyAt: new Date(), directory: p.directory ?? false, photos: p.directory ?? false },
    });
    userIds[p.name] = u._id;
  }
  const leaderId = userIds['Lerato Molefe'];

  /* events */
  const now = new Date();
  const nextSunday = new Date(now); nextSunday.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7)); nextSunday.setHours(9, 0, 0, 0);
  const watchnight = new Date(now.getFullYear(), 11, 31, 18, 0, 0, 0);
  const eventDocs = [
    { title: 'Sunday Service', slug: 'sunday-service', start: nextSunday, end: new Date(nextSunday.getTime() + 90 * 60000), place: 'Main sanctuary', description: 'Worship, word and fellowship. All are welcome.', category: 'service', capacity: 200 },
    { title: 'Watchnight Service', slug: 'watchnight-service', start: watchnight, end: new Date(watchnight.getTime() + 3 * 3600000), place: 'Main sanctuary', description: 'Cross into the new year together in prayer and praise.', category: 'service', capacity: 150 },
    { title: 'Youth Camp', slug: 'youth-camp', start: new Date(now.getTime() + 21 * 86400000), end: new Date(now.getTime() + 24 * 86400000), place: 'Camp site, Grabouw', description: 'Three days for the youth to grow in faith and friendship.', category: 'youth', capacity: 60 },
  ];
  for (const e of eventDocs) await upsert(Event, { slug: e.slug }, { ...e, published: true, rsvpOpen: true, reminder: true });

  /* series + sermons */
  await upsert(Series, { title: 'Perfected in love' }, { title: 'Perfected in love', description: 'A series on 1 John.' });
  const sermonDocs = [
    { title: 'Perfected in love', date: new Date(now.getTime() - 7 * 86400000), preacher: 'Pastor Sipho Dlamini', series: 'Perfected in love', videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ', scriptures: ['1JN.4.16-21'], summary: 'Love casts out fear.' },
    { title: 'The Shepherd leads', date: new Date(now.getTime() - 14 * 86400000), preacher: 'Pastor Sipho Dlamini', series: 'Perfected in love', scriptures: ['PSA.23.1-6'], summary: 'The Lord is my shepherd.' },
    { title: 'Rest in the Shepherd', date: new Date(now.getTime() - 21 * 86400000), preacher: 'Lerato Molefe', series: 'Perfected in love', scriptures: ['PSA.23.1', 'JHN.10.11'], summary: 'Finding rest in God.' },
  ];
  for (const s of sermonDocs) await upsert(Sermon, { title: s.title }, { ...s, published: true });

  /* groups & ministries */
  const groups = [
    { name: "Women's ministry", type: 'ministry', description: 'Sisters growing together in faith.', day: 'Saturday', time: '10:00', place: 'Fellowship hall', capacity: 40, leaderId },
    { name: 'Ushers', type: 'ministry', description: 'Welcome and seating on Sundays.', day: 'Sunday', time: '08:30', place: 'Main sanctuary', capacity: 20 },
    { name: 'Choir', type: 'ministry', description: 'Leading the church in worship.', day: 'Thursday', time: '18:30', place: 'Choir room', capacity: 30, leaderId },
    { name: 'Youth', type: 'ministry', description: 'High school and young adults.', day: 'Friday', time: '18:30', place: 'Youth hall', capacity: 60, leaderId },
    { name: 'Media team', type: 'ministry', description: 'Sound, stream and media.', day: 'Sunday', time: '07:30', place: 'Media booth', capacity: 12 },
    { name: 'Goodwood small group', type: 'group', description: 'A small group in Goodwood.', day: 'Tuesday', time: '19:00', place: 'Goodwood', capacity: 12, leaderId },
  ];
  for (const g of groups) await upsert(Group, { name: g.name }, { ...g, open: true, members: leaderId && g.leaderId ? [{ userId: g.leaderId, role: 'leader', joinedAt: new Date() }] : [] });

  /* kids classes */
  const classes = [
    { name: 'Little lambs', ages: '2-4', room: 'Room 1', ratio: 8 },
    { name: 'Bright stars', ages: '5-7', room: 'Room 2', ratio: 10 },
    { name: 'Explorers', ages: '8-12', room: 'Room 3', ratio: 12 },
  ];
  for (const c of classes) await upsert(KidsClass, { name: c.name }, c);

  /* reading plans — Psalms in 30 days + NT in a year */
  const psalms: { day: number; refs: string[]; title: string; verse: string; verseText: string }[] = [];
  for (let i = 1; i <= 30; i++) {
    const psalm = i <= 25 ? i : 26 + (i - 26) * 4;
    const ref = `PSA.${Math.min(psalm, 150)}`;
    psalms.push({
      day: i, refs: [ref], title: `Psalm ${Math.min(psalm, 150)}`,
      verse: ref + '.1', verseText: i === 23 ? 'The Lord is my shepherd; I shall not want.' : 'Blessed is the man that walketh not in the counsel of the ungodly.',
    });
  }
  await upsert(ReadingPlan, { title: 'Psalms in 30 days' }, { title: 'Psalms in 30 days', description: 'Read through the Psalms in a month.', days: 30, daysList: psalms, active: true });
  const ntBooks = ['MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV'];
  const ntDays = Array.from({ length: 365 }, (_, i) => {
    const b = ntBooks[Math.min(Math.floor(i / 14), ntBooks.length - 1)];
    return { day: i + 1, refs: [`${b}.1.1`], title: `${b} reading`, verse: `${b}.1.1`, verseText: '' };
  });
  await upsert(ReadingPlan, { title: 'New Testament in a year' }, { title: 'New Testament in a year', description: 'A chapter a day through the New Testament.', days: 365, daysList: ntDays, active: true });

  /* content */
  await upsert(Page, { slug: 'about' }, { slug: 'about', title: 'About us', published: true, sections: [{ type: 'text', visible: true, data: { heading: 'We are Perfecting Centre Church', body: 'A family of believers in Johannesburg, growing in the love of God and serving our city.' } }] });
  await upsert(Page, { slug: 'privacy' }, { slug: 'privacy', title: 'Privacy and POPIA', published: true, sections: [{ type: 'text', visible: true, data: { heading: 'Your privacy matters', body: 'Perfecting Centre Church collects only the information needed to care for you and run the church. You can ask for a copy of your data, correct it, or ask us to delete it at any time.' } }] });
  await upsert(MediaItem, { title: 'Sunday worship' }, { album: 'Services', title: 'Sunday worship', url: 'https://images.unsplash.com/photo-1438032005730-c779502df39b?w=1200', thumbUrl: 'https://images.unsplash.com/photo-1438032005730-c779502df39b?w=400', photoConsentOk: true, size: 120000 });
  await upsert(MediaItem, { title: 'Youth camp' }, { album: 'Youth', title: 'Youth camp', url: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=1200', thumbUrl: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=400', photoConsentOk: true, size: 98000 });
  await upsert(Announcement, { slug: 'service-time-change' }, { slug: 'service-time-change', title: 'Service time change this Sunday', body: 'This Sunday we start at 09:30 instead of 09:00. See you there!', category: 'urgent', audience: 'all', channels: ['push'], sentAt: new Date(), stats: { sent: 120, opened: 64 }, urgent: true });

  /* prayer, testimonies, visitors, care, inbox */
  await upsert(PrayerRequest, { text: "Please pray for my mother's recovery after surgery." }, { name: 'Thandi D.', text: "Please pray for my mother's recovery after surgery.", topic: 'healing', visibility: 'wall-named', status: 'open', prayedBy: [userIds['Sipho Nkosi']] });
  await upsert(PrayerRequest, { text: 'Pray for a new job. I have been searching for months.' }, { anonymous: true, text: 'Pray for a new job. I have been searching for months.', topic: 'work', visibility: 'wall-anon', status: 'open', prayedBy: [] });
  await upsert(PrayerRequest, { text: 'Thank God. Our son passed his exams.' }, { name: 'Sipho N.', text: 'Thank God. Our son passed his exams.', topic: 'praise', visibility: 'wall-named', status: 'open', prayedBy: [userIds['Thandi Dlamini'], userIds['Lerato Molefe']] });
  await upsert(Testimony, { title: 'God provided a job' }, { userId: userIds['Sipho Nkosi'], title: 'God provided a job', body: 'After months of searching, God opened a door.', consent: { name: true, photo: false }, status: 'published' });
  await upsert(Visitor, { cell: cell(20) }, { name: 'Lebo Mahlangu', cell: cell(20), email: 'lebo@example.com', area: 'Khayelitsha', source: 'website', stage: 'new' });
  await upsert(Visitor, { cell: cell(21) }, { name: 'Anna Botha', cell: cell(21), area: 'Claremont', source: 'invite', stage: 'contacted', contacts: [{ at: new Date(), how: 'phone', outcome: 'coming Sunday', notes: 'Happy to hear from us' }] });
  await upsert(CareRequest, { message: 'We need prayer and a meal after the funeral.' }, { guest: { name: 'The Ndlovu family', cell: cell(30) }, type: 'grief', message: 'We need prayer and a meal after the funeral.', urgency: 'high', status: 'open' });
  await upsert(InboxMessage, { subject: 'Baptism enquiry' }, { name: 'Michael Smith', email: 'michael@example.com', subject: 'Baptism enquiry', body: 'I would like to be baptised. What are the steps?', status: 'new' });
  await upsert(FinanceRecord, { description: 'Sunday offering' }, { date: now, type: 'income', category: 'offerings', amount: 12500, description: 'Sunday offering', by: userIds['Pieter van Wyk'] });
  await upsert(FinanceRecord, { description: 'Electricity bill' }, { date: now, type: 'expense', category: 'utilities', amount: 2100, description: 'Electricity bill', by: userIds['Pieter van Wyk'] });

  console.log('Seed complete.');
  console.log('Demo logins:');
  console.log('  Pastor   pastor@perfectingsaints.org   Pastor#2026');
  console.log('  Admin    admin@perfectingsaints.org    Admin#2026');
  console.log('  Treasury treasury@perfectingsaints.org Treasury#2026');
  console.log('  Member   thandi@example.com            Member#2026');
  console.log(`  Cells: ${cell(4)} (Thandi), ${cell(1)} (Pastor)`);
  await disconnectDb();
}

seed().catch(async (e) => {
  console.error('Seed failed:', e);
  await disconnectDb();
  process.exit(1);
});
