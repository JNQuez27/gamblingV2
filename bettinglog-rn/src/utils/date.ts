// Small date helpers. All dates in the app are plain "YYYY-MM-DD" strings so
// they group cleanly and never carry a timezone surprise.

export function todayKey(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Monday-based start of the week that `d` falls in, as a "YYYY-MM-DD" key.
export function weekStartKey(d: Date = new Date()): string {
  const copy = new Date(d);
  const dayOfWeek = (copy.getDay() + 6) % 7; // 0 = Monday
  copy.setDate(copy.getDate() - dayOfWeek);
  return todayKey(copy);
}

// Whole days between two date keys (b - a). Negative if b is before a.
export function daysBetween(aKey: string, bKey: string): number {
  const a = new Date(aKey).getTime();
  const b = new Date(bKey).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

// Whole years from a "YYYY-MM-DD" birthdate to today, or null if unparseable.
export function ageFromBirthdate(key: string): number | null {
  if (!key) return null;
  const b = new Date(key);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

// Manual formatters. Hermes' toLocale*String (Intl) costs ~20 ms per call on
// Android, so screens that format a date per list row (Diary, Journey Map)
// use these instead - same en-PH output, microseconds per call.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// "9:41 AM"
export function clockTime(d: Date): string {
  const h = d.getHours() % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

// "Jul 7"
export function shortMonthDay(d: Date): string {
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
}

// "Sep 2026"
export function shortMonthYear(d: Date): string {
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

// "Wednesday, July 9"
export function weekdayMonthDay(d: Date): string {
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

// "July 9, 2026"
export function prettyDate(key: string): string {
  return new Date(key).toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
