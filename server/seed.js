import bcrypt from 'bcrypt';
import { createPool, setupDatabase } from './db.js';
import { todayInZone, reportRanges } from './dates.js';

const email = 'demo@sweety.example';
const password = process.env.DEMO_PASSWORD;
if (!password || password.length < 8) {
  throw new Error('Set DEMO_PASSWORD to a local password of at least 8 characters before seeding.');
}
const pool = createPool();
try {
  await setupDatabase(pool);
  const today = todayInZone(process.env.APP_TIMEZONE || 'Asia/Kolkata');
  const ranges = reportRanges(today);
  const hash = await bcrypt.hash(password, 12);
  const { rows: [user] } = await pool.query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3) ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash RETURNING id',
    ['Demo Patient', email, hash]
  );
  const sample = [
    [today, 'morning', 108], [today, 'after_breakfast', 146], [today, 'after_lunch', 132],
    [ranges.monthToDate.start, 'after_dinner', 156], [ranges.monthly.start, 'morning', 112],
    [ranges.monthly.end, 'after_breakfast', 150], [ranges.monthly.end, 'after_lunch', 128]
  ];
  for (const [date, slot, value] of sample) {
    await pool.query('INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, reading_date, slot) DO NOTHING', [user.id, date, slot, value]);
  }
  console.log(`Demo account: ${email}\nSample readings created.`);
} finally {
  await pool.end();
}
