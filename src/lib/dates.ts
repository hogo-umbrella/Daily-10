// Plain date helpers. All dates are the phone's local time.
// A day is identified by its date key "YYYY-MM-DD".

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Title in the Today top bar, e.g. "Tue 16 March". */
export function formatDayTitle(date: Date): string {
  return `${WEEKDAYS_SHORT[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** Local calendar date as "YYYY-MM-DD" (used as the key of a day). */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Date key back to a local Date at noon (noon avoids daylight-saving edge cases). */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

/**
 * The device's IANA time zone ("Europe/Amsterdam"), sent with each sync so the server's
 * "today" (for Claude) matches this phone. Null when the device does not say.
 */
export function deviceTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === 'string' && tz ? tz : null;
  } catch {
    return null;
  }
}

export function addDays(key: string, n: number): string {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  const ms = fromDateKey(b).getTime() - fromDateKey(a).getTime();
  return Math.round(ms / 86_400_000);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(key: string): number {
  const js = fromDateKey(key).getDay();
  return js === 0 ? 7 : js;
}

/** The Monday of the week that holds this day (weeks run Monday to Sunday). */
export function weekStart(key: string): string {
  return addDays(key, 1 - isoWeekday(key));
}

/** Short day label used for "from Mon 15". */
export function formatShortDay(key: string): string {
  const d = fromDateKey(key);
  return `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()}`;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Tue 15 Dec": short weekday, day and short month. */
export function formatDayMonth(key: string): string {
  const d = fromDateKey(key);
  return `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

/** "Updated 18 Dec, 21:05": which version of the app is running (bottom of the Menu). */
export function updatedLine(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Updated ${at.getDate()} ${MONTHS_SHORT[at.getMonth()]}, ${two(at.getHours())}:${two(at.getMinutes())}`;
}

/** "December 2026": the title of a month calendar (month is 1–12). */
export function formatMonthYear(year: number, month: number): string {
  return `${MONTHS[month - 1]} ${year}`;
}

/** The month before or after (month is 1–12), across the year boundary. */
export function shiftMonth(year: number, month: number, n: number): [number, number] {
  const m = month - 1 + n;
  return [year + Math.floor(m / 12), (((m % 12) + 12) % 12) + 1];
}

/** Day and month numbers of a date key. */
export function dayAndMonth(key: string): { day: number; month: number } {
  const [, m, d] = key.split('-').map(Number);
  return { day: d, month: m };
}

/** Every day key from a (inclusive) to b (exclusive). */
export function daysFromUntil(a: string, b: string): string[] {
  const out: string[] = [];
  for (let k = a; k < b; k = addDays(k, 1)) out.push(k);
  return out;
}
