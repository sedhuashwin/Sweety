import test from 'node:test';
import assert from 'node:assert/strict';
import { isDate, reportRanges, todayInZone } from '../server/dates.js';
import { validateReading } from '../server/validation.js';

test('report ranges match the assignment example', () => {
  assert.deepEqual(reportRanges('2026-10-15'), {
    daily: { start: '2026-10-15', end: '2026-10-15' },
    monthToDate: { start: '2026-10-01', end: '2026-10-15' },
    monthly: { start: '2026-09-01', end: '2026-09-30' }
  });
});
test('previous month handles January and leap years', () => {
  assert.deepEqual(reportRanges('2027-01-01').monthly, { start: '2026-12-01', end: '2026-12-31' });
  assert.equal(reportRanges('2024-03-15').monthly.end, '2024-02-29');
  assert.equal(reportRanges('2026-03-15').monthly.end, '2026-02-28');
});
test('invalid calendar dates are rejected and timezone determines today', () => {
  assert.equal(isDate('2026-02-30'), false);
  assert.equal(isDate('2024-02-29'), true);
  assert.equal(isDate('2026-8-01'), false);
  assert.equal(todayInZone('Asia/Kolkata', new Date('2026-10-14T20:00:00Z')), '2026-10-15');
});
test('value boundaries, integers and future dates', () => {
  const body = { date: '2026-10-15', slot: 'morning', value: 40 };
  assert.equal(validateReading(body, '2026-10-15'), null);
  assert.equal(validateReading({ ...body, value: 600 }, '2026-10-15'), null);
  for (const value of [39, 601, 100.5, '100', true, null]) {
    assert.ok(validateReading({ ...body, value }, '2026-10-15'));
  }
  assert.match(validateReading({ ...body, date: '2026-10-16' }, '2026-10-15'), /future/);
});
