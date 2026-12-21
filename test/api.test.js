import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import bcrypt from 'bcrypt';
import { createApp } from '../server/app.js';
import { setupDatabase } from '../server/db.js';

let admin, pool, server, base, alice, bob, firstId;
const schema = 'test_' + randomBytes(8).toString('hex');
const date = '2026-10-15';
const testPassword = randomBytes(16).toString('hex');

before(async () => {
  if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL in .env and create the test database. See README.');
  admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await admin.query(`CREATE SCHEMA ${schema}`);
  pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, options: `-c search_path=${schema}` });
  await setupDatabase(pool);
  const app = createApp({
    pool, secret: randomBytes(32).toString('hex'),
    now: () => new Date('2026-10-15T09:00:00Z')
  });
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = 'http://127.0.0.1:' + server.address().port + '/api';
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (pool) await pool.end();
  if (admin) {
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
});
async function call(path, { method = 'GET', body, cookie } = {}) {
  const headers = { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}) };
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0], setCookie: response.headers.get('set-cookie') };
}
const register = (name, email) => call('/auth/register', { method: 'POST', body: { name, email, password: testPassword } });
const login = (email, password = testPassword) => call('/auth/login', { method: 'POST', body: { email, password } });
const add = (cookie, reading) => call('/readings', { method: 'POST', cookie, body: reading });

test('protected routes require login', async () => {
  assert.equal((await call('/readings')).status, 401);
  assert.equal((await call('/reports?date=' + date)).status, 401);
});
test('register normalizes email and stores a bcrypt hash', async () => {
  const result = await register('Alice', 'ALICE@example.com');
  assert.equal(result.status, 201);
  assert.equal(result.body.user.email, 'alice@example.com');
  assert.equal(result.body.user.password_hash, undefined);
  const { rows: [record] } = await pool.query('SELECT password_hash FROM users WHERE email=$1', ['alice@example.com']);
  assert.notEqual(record.password_hash, testPassword);
  assert.ok(await bcrypt.compare(testPassword, record.password_hash));
  assert.equal((await register('Duplicate', 'alice@example.com')).status, 409);
  assert.equal((await register('Bob', 'bob@example.com')).status, 201);
});
test('invalid signup and wrong credentials are rejected; login establishes private session', async () => {
  assert.equal((await register('', 'invalid')).status, 400);
  assert.equal((await login('alice@example.com', 'wrong')).status, 401);
  assert.equal((await login('unknown@example.com')).status, 401);
  const success = await login(' ALICE@example.com ');
  assert.equal(success.status, 200);
  assert.match(success.setCookie, /HttpOnly/i);
  assert.match(success.setCookie, /SameSite=Strict/i);
  alice = success.cookie;
  bob = (await login('bob@example.com')).cookie;
  assert.equal((await call('/auth/session', { cookie: alice })).body.user.name, 'Alice');
});
test('empty reports contain count zero and no misleading statistics', async () => {
  const result = await call('/reports?date=' + date, { cookie: alice });
  assert.equal(result.status, 200);
  for (const report of Object.values(result.body)) {
    assert.equal(report.count, 0);
    assert.equal(report.average, null);
    assert.equal(report.highest, null);
    assert.equal(report.lowest, null);
  }
  assert.deepEqual(result.body.daily.readings, []);
});
test('server validates readings before writing', async () => {
  const sample = { date, slot: 'morning', value: 100 };
  for (const invalid of [
    { value: null }, { value: '' }, { value: 39 }, { value: 601 }, { value: 100.2 },
    { value: 'abc' }, { value: true }, { date: '2026-10-16' }, { date: '2026-09-31' }, { slot: 'midnight' }
  ]) assert.equal((await add(alice, { ...sample, ...invalid })).status, 400, JSON.stringify(invalid));
});
test('simultaneous same-slot requests allow exactly one insert', async () => {
  const results = await Promise.all(Array.from({ length: 5 }, () => add(alice, { date, slot: 'morning', value: 100 })));
  assert.equal(results.filter(r => r.status === 201).length, 1);
  assert.equal(results.filter(r => r.status === 409).length, 4);
  firstId = results.find(r => r.status === 201).body.reading.id;
});
test('four slots per day and clear duplicate/fifth-reading errors', async () => {
  for (const [slot, value] of [['after_breakfast', 160], ['after_lunch', 130], ['after_dinner', 121]]) {
    assert.equal((await add(alice, { date, slot, value })).status, 201);
  }
  const fifth = await add(alice, { date, slot: 'after_lunch', value: 115 });
  assert.equal(fifth.status, 409);
  assert.match(fifth.body.error, /After lunch/);
  assert.match(fifth.body.error, /only 4/);
  const result = await call('/readings?date=' + date, { cookie: alice });
  assert.equal(result.body.readings.length, 4);
  assert.deepEqual(result.body.readings.map(r => r.slot), ['morning', 'after_breakfast', 'after_lunch', 'after_dinner']);
});
test('database constraints independently enforce valid slots, glucose range and uniqueness', async () => {
  const { rows: [user] } = await pool.query("SELECT id FROM users WHERE email='alice@example.com'");
  await assert.rejects(pool.query('INSERT INTO readings (user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [user.id, date, 'morning', 100]), { code: '23505' });
  await assert.rejects(pool.query('INSERT INTO readings (user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [user.id, date, 'other', 100]), { code: '23514' });
  await assert.rejects(pool.query('INSERT INTO readings (user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4)', [user.id, '2026-10-14', 'morning', 999]), { code: '23514' });
});
test('another user cannot see, edit or delete the first user’s reading', async () => {
  assert.deepEqual((await call('/readings', { cookie: bob })).body.readings, []);
  const body = { date, slot: 'morning', value: 140 };
  assert.equal((await call('/readings/' + firstId, { method: 'PUT', cookie: bob, body })).status, 404);
  assert.equal((await call('/readings/' + firstId, { method: 'DELETE', cookie: bob, body: {} })).status, 404);
  assert.equal((await add(bob, body)).status, 201);
  assert.equal((await call('/reports?date=' + date, { cookie: bob })).body.daily.average, 140);
});
test('reports use exact inclusive date ranges, round averages and exclude other users', async () => {
  const old = [
    ['2026-10-01', 'morning', 80],
    ['2026-10-14', 'after_lunch', 123],
    ['2026-09-01', 'morning', 90],
    ['2026-09-30', 'after_lunch', 111],
    ['2026-08-31', 'morning', 600]
  ];
  for (const [date, slot, value] of old) assert.equal((await add(alice, { date, slot, value })).status, 201);
  const { body } = await call('/reports?date=' + date, { cookie: alice });
  assert.equal(body.daily.average, 127.8);
  assert.equal(body.daily.highest, 160);
  assert.equal(body.daily.lowest, 100);
  assert.equal(body.daily.count, 4);
  assert.equal(body.monthToDate.average, 119);
  assert.equal(body.monthToDate.count, 6);
  assert.equal(body.monthly.average, 100.5);
  assert.equal(body.monthly.count, 2);
  assert.equal(body.monthly.highest, 111);
  const earlier = await call('/reports?date=2026-10-14', { cookie: alice });
  assert.equal(earlier.body.monthToDate.count, 2);
  assert.equal((await call('/reports?date=2026-10-16', { cookie: alice })).status, 400);
});
test('edit permits current slot, prevents collision and refreshes report calculations; delete works', async () => {
  const edit = { method: 'PUT', cookie: alice, body: { date, slot: 'morning', value: 99 } };
  assert.equal((await call('/readings/' + firstId, edit)).status, 200);
  assert.equal((await call('/readings/' + firstId, { ...edit, body: { ...edit.body, slot: 'after_lunch' } })).status, 409);
  assert.equal((await call('/reports?date=' + date, { cookie: alice })).body.daily.lowest, 99);
  assert.equal((await call('/readings/' + firstId, { method: 'DELETE', cookie: alice, body: {} })).status, 200);
  const report = (await call('/reports?date=' + date, { cookie: alice })).body.daily;
  assert.equal(report.count, 3);
  assert.equal(report.average, 137);
  assert.equal((await add(alice, { date, slot: 'morning', value: 40 })).status, 201);
});
test('logout clears browser session cookie', async () => {
  const result = await call('/auth/logout', { method: 'POST', cookie: alice, body: {} });
  assert.equal(result.status, 200);
  assert.match(result.setCookie, /sweety_session=;/);
  assert.equal((await call('/auth/session')).status, 401);
});
