import { isDate } from './dates.js';

export const slots = {
  morning: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner'
};

export function validateReading(body, today) {
  const { date, slot, value } = body ?? {};
  if (value === '' || value === null || value === undefined ||
      (typeof value === 'string' && value.trim() === '')) return 'Please enter a glucose value.';
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 40 || value > 600) {
    return 'Value must be a whole number between 40 and 600 mg/dl.';
  }
  if (!isDate(date)) return 'Please enter a valid date.';
  if (date > today) return 'Date cannot be in the future.';
  if (typeof slot !== 'string' || !Object.hasOwn(slots, slot)) return 'Please select a valid time slot.';
  return null;
}

export function validateRegistration(body) {
  const { name, email, password } = body ?? {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) return 'Please enter a name of 1 to 100 characters.';
  if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Please enter a valid email address.';
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) return 'Password must contain at least 8 characters and at most 72 UTF-8 bytes.';
  return null;
}
