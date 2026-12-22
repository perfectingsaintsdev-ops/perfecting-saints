import { connectDb, disconnectDb } from './db.js';
import { User } from './models.js';
import { hashPassword, validatePassword } from './lib/util.js';

// Creates the staff logins only: no sample content. Existing accounts are never changed.
const staff = [
  { name: 'Sipho Dlamini', cell: '+27820000001', email: 'pastor@perfectingsaints.org', role: 'pastor', ministries: ['Pastoral'] },
  { name: 'Naledi Khumalo', cell: '+27820000002', email: 'admin@perfectingsaints.org', role: 'admin', ministries: ['Office'] },
  { name: 'Pieter van Wyk', cell: '+27820000003', email: 'treasury@perfectingsaints.org', role: 'treasurer', ministries: ['Finance'] },
];

async function seed() {
  const password = process.env['SEED_PASSWORD'] ?? '';
  const problem = password.length < 12 ? 'Use at least 12 characters' : validatePassword(password);
  if (problem) throw new Error(`SEED_PASSWORD: ${problem}`);

  const db = await connectDb();
  console.log(`Database: ${db.connection.name} on ${db.connection.host}`);

  for (const s of staff) {
    if (await User.exists({ $or: [{ cell: s.cell }, { email: s.email }] })) {
      console.log(`Already exists, password NOT changed: ${s.email}`);
      continue;
    }
    await User.create({
      ...s,
      passwordHash: await hashPassword(password),
      status: 'leader',
      memberSince: new Date(),
      consent: { privacyAt: new Date(), directory: false, photos: false },
    });
    console.log(`Created ${s.role}: ${s.email}`);
  }
  await disconnectDb();
}

seed().catch(async (e) => {
  console.error('Seed failed:', e instanceof Error ? e.message : e);
  await disconnectDb();
  process.exit(1);
});
