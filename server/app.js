import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { isDate, reportRanges, todayInZone } from './dates.js';
import { slots, validateReading, validateRegistration } from './validation.js';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const safeReading = "id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, value";
const cookieName = 'sweety_session';
const sessionDuration = 8 * 60 * 60 * 1000;
const csrfMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function createApp({ pool, secret, timeZone = 'Asia/Kolkata', now = () => new Date(), secureCookies = false }) {
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
  // Validate timezone at startup, so a typo does not cause unexpected date errors later.
  todayInZone(timeZone, now());
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  const today = () => todayInZone(timeZone, now());
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: secureCookies, path: '/' };
  const fail = (res, status, message) => res.status(status).json({ error: message });
  const schemaUser = user => ({ id: user.id, name: user.name, email: user.email });

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // JSON mutation routes and Strict same-site cookies protect against ordinary cross-site form submissions.
    if (csrfMethods.has(req.method) && !req.is('application/json')) {
      return fail(res, 415, 'Please send JSON data.');
    }
    next();
  });

  function setSession(res, user) {
    const token = jwt.sign({}, secret, { subject: String(user.id), expiresIn: '8h', algorithm: 'HS256' });
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionDuration });
  }

  async function authenticate(req, res, next) {
    const cookie = (req.headers.cookie ?? '').split(';').map(part => part.trim()).find(part => part.startsWith(cookieName + '='));
    if (!cookie) return fail(res, 401, 'Please log in.');
    let id;
    try {
      const claims = jwt.verify(decodeURIComponent(cookie.slice(cookieName.length + 1)), secret, { algorithms: ['HS256'] });
      id = Number(claims.sub);
      if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid user');
    } catch {
      return fail(res, 401, 'Your session has expired. Please log in again.');
    }
    const { rows: [user] } = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [id]);
    if (!user) return fail(res, 401, 'Please log in.');
    req.user = user;
    next();
  }

  app.post('/api/auth/register', async (req, res) => {
    const error = validateRegistration(req.body);
    if (error) return fail(res, 400, error);
    const { name, email, password } = req.body;
    try {
      const hash = await bcrypt.hash(password, 12);
      const { rows: [user] } = await pool.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
        [name.trim(), email.trim().toLowerCase(), hash]
      );
      return res.status(201).json({ user: schemaUser(user), message: 'Account created. Please log in.' });
    } catch (error) {
      if (error.code === '23505') return fail(res, 409, 'An account already exists with this email.');
      throw error;
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || Buffer.byteLength(password) > 72) {
      return fail(res, 400, 'Please enter your email and password.');
    }
    const { rows: [user] } = await pool.query('SELECT id, name, email, password_hash FROM users WHERE email = $1', [email.trim().toLowerCase()]);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return fail(res, 401, 'Incorrect email or password.');
    setSession(res, user);
    return res.json({ user: schemaUser(user), today: today() });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie(cookieName, cookieOptions);
    return res.json({ message: 'Logged out.' });
  });

  app.get('/api/auth/session', authenticate, (req, res) => res.json({ user: schemaUser(req.user), today: today() }));
  app.use('/api/readings', authenticate);
  app.use('/api/reports', authenticate);

  const sortOrder = "reading_date DESC, CASE slot WHEN 'morning' THEN 1 WHEN 'after_breakfast' THEN 2 WHEN 'after_lunch' THEN 3 ELSE 4 END";
  app.get('/api/readings', async (req, res) => {
    const { date } = req.query;
    if (date !== undefined && (!isDate(date) || date > today())) return fail(res, 400, 'Please select a valid date that is not in the future.');
    const { rows } = await pool.query(
      `SELECT ${safeReading} FROM readings WHERE user_id = $1${date === undefined ? '' : ' AND reading_date = $2'} ORDER BY ${sortOrder}`,
      date === undefined ? [req.user.id] : [req.user.id, date]
    );
    res.json({ readings: rows });
  });

  // All four valid slot names are enforced by PostgreSQL, with one row per user/date/slot.
  // The unique constraint also prevents concurrent duplicate inserts, so a fifth reading is impossible.
  async function writeReading(req, res, id = null) {
    const error = validateReading(req.body, today());
    if (error) return fail(res, 400, error);
    const { date, slot, value } = req.body;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Serialize writes by this user; DB uniqueness remains the final safety net.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [req.user.id]);
      if (id !== null) {
        const owned = await client.query('SELECT id FROM readings WHERE id = $1 AND user_id = $2 FOR UPDATE', [id, req.user.id]);
        if (!owned.rowCount) {
          await client.query('ROLLBACK');
          return fail(res, 404, 'Reading not found.');
        }
      }
      const { rows } = await client.query('SELECT slot FROM readings WHERE user_id = $1 AND reading_date = $2 AND ($3::integer IS NULL OR id <> $3)', [req.user.id, date, id]);
      if (rows.some(row => row.slot === slot)) {
        await client.query('ROLLBACK');
        const message = `You already have an ${slots[slot]} reading for this date.`;
        return fail(res, 409, rows.length >= 4 ? `${message} You can add only 4 readings per day.` : message);
      }
      if (rows.length >= 4) {
        await client.query('ROLLBACK');
        return fail(res, 409, 'You can add only 4 readings per day.');
      }
      const { rows: [reading] } = id === null
        ? await client.query(`INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1,$2,$3,$4) RETURNING ${safeReading}`, [req.user.id, date, slot, value])
        : await client.query(`UPDATE readings SET reading_date=$2, slot=$3, value=$4 WHERE user_id=$1 AND id=$5 RETURNING ${safeReading}`, [req.user.id, date, slot, value, id]);
      await client.query('COMMIT');
      return res.status(id === null ? 201 : 200).json({ reading });
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505') return fail(res, 409, `You already have an ${slots[slot]} reading for this date.`);
      throw error;
    } finally {
      client.release();
    }
  }

  app.post('/api/readings', (req, res) => writeReading(req, res));
  function validId(value) {
    return /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 2147483647;
  }
  app.put('/api/readings/:id', (req, res) => {
    if (!validId(req.params.id)) return fail(res, 404, 'Reading not found.');
    return writeReading(req, res, Number(req.params.id));
  });
  app.delete('/api/readings/:id', async (req, res) => {
    if (!validId(req.params.id)) return fail(res, 404, 'Reading not found.');
    const result = await pool.query('DELETE FROM readings WHERE id = $1 AND user_id = $2', [Number(req.params.id), req.user.id]);
    if (!result.rowCount) return fail(res, 404, 'Reading not found.');
    return res.status(200).json({ message: 'Reading deleted.' });
  });

  app.get('/api/reports', async (req, res) => {
    const date = req.query.date;
    if (!isDate(date)) return fail(res, 400, 'Please select a valid report date.');
    if (date > today()) return fail(res, 400, 'Date cannot be in the future.');
    const ranges = reportRanges(date);
    // One query gives all report inputs from a single database snapshot.
    const { rows } = await pool.query(
      `SELECT ${safeReading} FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3 ORDER BY ${sortOrder}`,
      [req.user.id, ranges.monthly.start, date]
    );
    const reports = Object.fromEntries(Object.entries(ranges).map(([name, range]) => {
      const entries = rows.filter(r => r.date >= range.start && r.date <= range.end);
      const values = entries.map(r => r.value);
      const stats = {
        ...range, count: values.length,
        highest: values.length ? Math.max(...values) : null,
        lowest: values.length ? Math.min(...values) : null,
        average: values.length ? Math.round(values.reduce((sum, n) => sum + n, 0) / values.length * 10) / 10 : null
      };
      return [name, name === 'daily' ? { ...stats, readings: entries } : stats];
    }));
    res.json(reports);
  });

  app.use('/api', (req, res) => fail(res, 404, 'Endpoint not found.'));
  const staticDir = fileURLToPath(new URL('../client/dist/', import.meta.url));
  if (existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get('/', (req, res) => res.sendFile(staticDir + 'index.html'));
  }
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') return fail(res, 400, 'Invalid JSON request.');
    if (error.type === 'entity.too.large') return fail(res, 413, 'Request is too large.');
    console.error(error.message);
    return fail(res, 500, 'Something went wrong. Please try again.');
  });
  return app;
}
