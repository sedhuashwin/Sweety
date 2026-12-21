export function todayInZone(timeZone = 'Asia/Kolkata', now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now);
  const get = type => parts.find(part => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01') return false;
  const time = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(time.getTime()) && time.toISOString().slice(0, 10) === value;
}

export function reportRanges(date) {
  const [year, month] = date.split('-').map(Number);
  // Set UTC month on an already valid date to handle year and leap-day boundaries.
  const first = new Date(date + 'T00:00:00Z');
  first.setUTCDate(1);
  const previousEnd = new Date(first);
  previousEnd.setUTCDate(0);
  const previousStart = new Date(previousEnd);
  previousStart.setUTCDate(1);
  const iso = value => value.toISOString().slice(0, 10);
  return {
    daily: { start: date, end: date },
    monthToDate: { start: iso(first), end: date },
    monthly: { start: iso(previousStart), end: iso(previousEnd) }
  };
}
