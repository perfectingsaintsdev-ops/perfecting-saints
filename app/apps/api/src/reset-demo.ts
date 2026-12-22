import crypto from 'node:crypto';
import { connectDb, disconnectDb } from './db.js';
import { User, RefreshToken } from './models.js';
import { hashPassword, validatePassword } from './lib/util.js';

// The demo passwords in seed.ts are public. Staff get SEED_PASSWORD; other demo accounts get a random one.
const staff = ['pastor@perfectingsaints.org', 'admin@perfectingsaints.org', 'treasury@perfectingsaints.org'];
const others = ['thandi@example.com', 'sipho@example.com', 'lerato@example.com', 'mandla@example.com', 'zanele@example.com'];

async function reset() {
  const password = process.env['SEED_PASSWORD'] ?? '';
  const problem = password.length < 12 ? 'Use at least 12 characters' : validatePassword(password);
  if (problem) throw new Error(`SEED_PASSWORD: ${problem}`);

  const db = await connectDb();
  console.log(`Database: ${db.connection.name} on ${db.connection.host}`);

  for (const email of [...staff, ...others]) {
    const user = await User.findOne({ email });
    if (!user) {
      console.log(`Not found: ${email}`);
      continue;
    }
    const isStaff = staff.includes(email);
    user.passwordHash = await hashPassword(isStaff ? password : crypto.randomBytes(32).toString('hex'));
    await user.save();
    await RefreshToken.deleteMany({ userId: user._id });
    console.log(`${isStaff ? 'New password set' : 'Demo account locked'} (role ${user.role}): ${email}`);
  }
  await disconnectDb();
}

reset().catch(async (e) => {
  console.error('Reset failed:', e instanceof Error ? e.message : e);
  await disconnectDb();
  process.exit(1);
});
