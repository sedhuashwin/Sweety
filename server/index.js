import { createPool } from './db.js';
import { createApp } from './app.js';
const pool = createPool();
await pool.query('SELECT 1');
const port = Number(process.env.PORT || 4000);
const app = createApp({
  pool, secret: process.env.JWT_SECRET,
  timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  secureCookies: process.env.NODE_ENV === 'production'
});
const server = app.listen(port, '127.0.0.1', () => console.log(`Sweety API running at http://localhost:${port}`));
const stop = () => server.close(async () => { await pool.end(); process.exit(0); });
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
