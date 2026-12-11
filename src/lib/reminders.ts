// Pure rules for reminders and the weekly review time (Menu → Reminders, Menu → Weekly
// review, onboarding Flow-03-Rhythm). The phone's local time decides (docs/05 item 19).
import { addDays, fromDateKey, isoWeekday, toDateKey } from './dates';

export type ReminderKind = 'morning' | 'evening';
export type ReminderSetting = { kind: ReminderKind; time: string; enabled: boolean };
export type ReviewSetting = { remind_me: boolean; weekday: number; time: string };

export const DEFAULT_REMINDERS: ReminderSetting[] = [
  { kind: 'morning', time: '07:15', enabled: true },
  { kind: 'evening', time: '21:00', enabled: true },
];
export const DEFAULT_REVIEW: ReviewSetting = { remind_me: true, weekday: 7, time: '10:00' };

const WEEKDAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** "07:15" → { h: 7, m: 15 }; null when it is not a valid 24-hour time. */
export function parseTime(s: string): { h: number; m: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return { h, m: min };
}

/** Normalised "HH:MM", or null when invalid ("7:5" is not a time; "7:05" → "07:05"). */
export function normaliseTime(s: string): string | null {
  const t = parseTime(s);
  if (!t) return null;
  return `${String(t.h).padStart(2, '0')}:${String(t.m).padStart(2, '0')}`;
}

/** "2 on" for the Menu row. */
export function remindersOnText(rs: Pick<ReminderSetting, 'enabled'>[]): string {
  return `${rs.filter((r) => r.enabled).length} on`;
}

/** "Sunday 10:00" for the Menu row; "Off" when Remind me is off. */
export function reviewSummary(r: ReviewSetting): string {
  if (!r.remind_me) return 'Off';
  return `${WEEKDAY_FULL[r.weekday - 1]} ${r.time}`;
}

/** "Sun 10:00" (onboarding). */
export function reviewShort(r: Pick<ReviewSetting, 'weekday' | 'time'>): string {
  return `${WEEKDAY_SHORT[r.weekday - 1]} ${r.time}`;
}

export type PlannedNotification = {
  /** Stable id: kind + day, so rescheduling replaces rather than doubles. */
  id: string;
  kind: ReminderKind | 'review';
  at: Date;
  title: string;
  body: string;
};

function at(day: string, time: string): Date | null {
  const t = parseTime(time);
  if (!t) return null;
  const d = fromDateKey(day);
  d.setHours(t.h, t.m, 0, 0);
  return d;
}

/**
 * The notifications for the next `days` days from `now`, one per moment. Times already
 * passed are left out. "If it is already done, nothing is sent": the evening check of a
 * day with nothing open is left out (known only for today, so later days are planned and
 * re-planned when the app is used), and so is the review of a week already reviewed.
 */
export function planNotifications(
  now: Date,
  reminders: ReminderSetting[],
  review: ReviewSetting,
  opts: { openToday: number; reviewedWeeks?: Set<string>; days?: number } = { openToday: 1 },
): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  const today = toDateKey(now);
  const days = opts.days ?? 7;
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    for (const r of reminders) {
      if (!r.enabled) continue;
      const when = at(day, r.time);
      if (!when || when <= now) continue;
      if (r.kind === 'evening' && day === today && opts.openToday === 0) continue;
      out.push(
        r.kind === 'morning'
          ? { id: `morning-${day}`, kind: 'morning', at: when, title: 'Daily 10', body: 'Your card for today' }
          : { id: `evening-${day}`, kind: 'evening', at: when, title: 'Daily 10', body: 'What is still open today' },
      );
    }
    if (review.remind_me && isoWeekday(day) === review.weekday) {
      const when = at(day, review.time);
      const weekMonday = addDays(day, 1 - isoWeekday(day));
      if (when && when > now && !opts.reviewedWeeks?.has(weekMonday)) {
        out.push({ id: `review-${day}`, kind: 'review', at: when, title: 'Daily 10', body: 'This week is ready to review' });
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

// ---------- birthdays ----------

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const MONTH_CHIPS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** "16 March". */
export function birthdayText(day: number, month: number): string {
  return `${day} ${MONTHS[month - 1]}`;
}

/** The age someone turns in the year of `dateKey` (null without a birth year, or before birth). */
export function ageOn(birthYear: number | null | undefined, dateKey: string): number | null {
  if (!birthYear) return null;
  const age = Number(dateKey.slice(0, 4)) - birthYear;
  return age >= 0 ? age : null;
}

/** The birthday box: "Lotte turns 40 today", or "Lotte’s birthday today" without a birth year. */
export function birthdayBoxText(name: string, age: number | null): string {
  return age !== null && age > 0 ? `${name} turns ${age} today` : `${name}’s birthday today`;
}

/** "Year" field: digits only, at most four. */
export function yearInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

/**
 * The optional birth year: empty is fine (no age); otherwise 1900 up to this year, and a 29
 * February only in a leap year. Returns the year, null for empty, or a message.
 */
export function checkBirthYear(raw: string, day: number, month: number, today: string): number | null | string {
  if (!raw.trim()) return null;
  const y = Number(raw);
  const now = Number(today.slice(0, 4));
  if (!Number.isInteger(y) || y < 1900 || y > now) return `Year: 1900 to ${now}, or leave it empty.`;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  if (month === 2 && day === 29 && !leap) return `${y} had no 29 February.`;
  return y;
}

/** Is day/month a date that exists in some year (29 February counts)? */
export function validBirthday(day: number, month: number): boolean {
  return Number.isInteger(day) && Number.isInteger(month) && month >= 1 && month <= 12 && day >= 1 && day <= MONTH_DAYS[month - 1];
}

/** Does a birthday fall on this day? 29 February shows on 28 February in a non-leap year. */
export function birthdayFallsOn(day: number, month: number, dateKey: string): boolean {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (m === month && d === day) return true;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return month === 2 && day === 29 && !leap && m === 2 && d === 28;
}

export type BirthdayDismissal = { birthday_id: string; date: string };

/**
 * The birthday boxes to show on a day (owner change, 5 Dec 2026): one per birthday that falls
 * on that day, sorted by name, minus the ones closed with "×" on that same date. A close counts
 * for that date only, so the birthday shows again next year.
 */
export function birthdaysToShow<T extends { id: string; name: string; day: number; month: number }>(
  birthdays: T[],
  dismissals: BirthdayDismissal[],
  dateKey: string,
): T[] {
  const closed = new Set(dismissals.filter((x) => x.date === dateKey).map((x) => x.birthday_id));
  return birthdays
    .filter((b) => birthdayFallsOn(b.day, b.month, dateKey) && !closed.has(b.id))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** VoiceOver label of the "×" on a birthday box. */
export function closeBirthdayLabel(name: string): string {
  return `Close ${name}’s birthday`;
}

/** Birthdays in calendar order (as in App-Menu: 16 March, 17 March, 2 April …). */
export function sortBirthdays<T extends { day: number; month: number; name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.month - b.month || a.day - b.day || a.name.localeCompare(b.name));
}

/** "Day" field: digits only, at most two. */
export function dayInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 2);
}

// ---------- weekly review: past weeks (docs/05 item 14) ----------

/** Ring colour by the on-schedule rule: green ≥ 70%, orange 50–69%, red < 50%. */
export function scoreColour(done: number, planned: number): 'green' | 'orange' | 'red' {
  if (planned <= 0) return 'green';
  const s = done / planned;
  if (s >= 0.7) return 'green';
  if (s >= 0.5) return 'orange';
  return 'red';
}

/** ISO week number of the week holding this day. */
export function isoWeekNumber(dateKey: string): number {
  const d = fromDateKey(dateKey);
  const thursday = new Date(d);
  thursday.setDate(d.getDate() + 4 - (isoWeekday(dateKey)));
  const yearStart = new Date(thursday.getFullYear(), 0, 1, 12);
  return Math.floor((thursday.getTime() - yearStart.getTime()) / 86_400_000 / 7) + 1;
}

/** "15 – 21 March" or "29 March – 4 April". */
export function weekRangeText(monday: string): string {
  const sunday = addDays(monday, 6);
  const [, m1, d1] = monday.split('-').map(Number);
  const [, m2, d2] = sunday.split('-').map(Number);
  if (m1 === m2) return `${d1} – ${d2} ${MONTHS[m2 - 1]}`;
  return `${d1} ${MONTHS[m1 - 1]} – ${d2} ${MONTHS[m2 - 1]}`;
}

/** The month a week belongs to: the month of its Thursday (docs/05 item 5). "March 2027". */
export function weekMonthLabel(monday: string): string {
  const thu = addDays(monday, 3);
  const [y, m] = thu.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Mondays of the finished weeks from the week of `firstDay` up to (not including) this week, newest first. */
export function pastWeekStarts(firstDay: string, today: string): string[] {
  const thisMonday = addDays(today, 1 - isoWeekday(today));
  const out: string[] = [];
  for (let m = addDays(firstDay, 1 - isoWeekday(firstDay)); m < thisMonday; m = addDays(m, 7)) out.push(m);
  return out.reverse();
}
