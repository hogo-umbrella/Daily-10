// Feedback round 1, item 6: "Good to know" notes. A dated note (not a task) that shows above the
// card on every day from its From date until its Until date, next to birthdays. Kept apart from
// Reminders on purpose.
import { daysBetween, formatDayMonth } from './dates';

export type GoodToKnow = {
  id: string;
  text: string;
  fromDate: string;
  untilDate: string;
  repeatsYearly: boolean;
  /** × or "Hide for today": hidden on this one day. */
  hiddenOn: string | null;
  createdAt: string;
  /** Added by Claude (shown as "from Claude" in the Menu list and the note sheet). */
  fromClaude?: boolean;
};

/**
 * Shown on `day`: inside the range (both ends included), or for a yearly note inside the same
 * range in a later year (so it also shows when you look a year ahead), and not hidden that day.
 */
export function isVisibleOn(
  n: Pick<GoodToKnow, 'fromDate' | 'untilDate' | 'hiddenOn'> & { repeatsYearly?: boolean },
  day: string,
): boolean {
  if (n.hiddenOn === day) return false;
  if (n.fromDate <= day && day <= n.untilDate) return true;
  if (!n.repeatsYearly || day < n.fromDate) return false;
  const years = Number(day.slice(0, 4)) - Number(n.fromDate.slice(0, 4));
  for (const k of [years - 1, years]) {
    if (k < 1) continue;
    if (shiftYears(n.fromDate, k) <= day && day <= shiftYears(n.untilDate, k)) return true;
  }
  return false;
}

/** The same date `n` years later; 29 February becomes 28 February in a year without it. */
export function shiftYears(key: string, n: number): string {
  const y = Number(key.slice(0, 4)) + n;
  let md = key.slice(5);
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  if (md === '02-29' && !leap) md = '02-28';
  return `${y}-${md}`;
}

/** The same date one year later; 29 February becomes 28 February. */
export function nextYear(key: string): string {
  return shiftYears(key, 1);
}

/**
 * Every year: once the Until date has passed, both dates move on a year (again, until the range
 * is not over yet). Returns null when nothing changes (one-time notes, or not over yet).
 */
export function rollForward(
  n: Pick<GoodToKnow, 'fromDate' | 'untilDate' | 'repeatsYearly'>,
  today: string,
): { fromDate: string; untilDate: string } | null {
  if (!n.repeatsYearly || n.untilDate >= today) return null;
  let { fromDate, untilDate } = n;
  while (untilDate < today) {
    fromDate = nextYear(fromDate);
    untilDate = nextYear(untilDate);
  }
  return { fromDate, untilDate };
}

/** A one-time note whose last day has passed: it stays in the list under "Ended". */
export function hasEnded(n: Pick<GoodToKnow, 'untilDate' | 'repeatsYearly'>, today: string): boolean {
  return !n.repeatsYearly && n.untilDate < today;
}

/** Countdown on the right of the box: "today", "tomorrow", "19 days" (to the last day). */
export function countdownText(untilDate: string, today: string): string {
  const n = daysBetween(today, untilDate);
  if (n <= 0) return 'today';
  if (n === 1) return 'tomorrow';
  return `${n} days`;
}

/** Under the title of the note sheet: "In 19 days · Sat 6 Feb" ("Today · …", "Tomorrow · …"). */
export function inDaysText(untilDate: string, today: string): string {
  const n = daysBetween(today, untilDate);
  const when = n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
  return `${when} · ${formatDayMonth(untilDate)}`;
}

/** Under "Hide for today". */
export function hideNote(untilDate: string, today: string): string {
  return untilDate <= today ? 'It’s gone after today.' : `It shows again tomorrow, until ${formatDayMonth(untilDate)}.`;
}

/** "Mon 21 Dec – Sun 3 Jan · every year" (no "· every year" when it doesn't repeat). */
export function rangeText(fromDate: string, untilDate: string, repeatsYearly = false): string {
  const range = fromDate === untilDate ? formatDayMonth(fromDate) : `${formatDayMonth(fromDate)} – ${formatDayMonth(untilDate)}`;
  return repeatsYearly ? `${range} · every year` : range;
}

/** Number of days in the range, both ends included. */
export function rangeDays(fromDate: string, untilDate: string): number {
  return daysBetween(fromDate, untilDate) + 1;
}

/** "On your Today screen for 29 days, every year." */
export function summaryText(fromDate: string, untilDate: string, repeatsYearly: boolean): string {
  const n = rangeDays(fromDate, untilDate);
  return `On your Today screen for ${n} ${n === 1 ? 'day' : 'days'}${repeatsYearly ? ', every year' : ''}.`;
}

/** Today's boxes: soonest last day first, then oldest first. */
export function sortForDay<T extends Pick<GoodToKnow, 'untilDate' | 'createdAt'>>(list: T[]): T[] {
  return [...list].sort((a, b) => a.untilDate.localeCompare(b.untilDate) || a.createdAt.localeCompare(b.createdAt));
}

/** The Menu list: running ones by From date, then the ended ones (newest ended first). */
export function splitForList<T extends GoodToKnow>(list: T[], today: string): { current: T[]; ended: T[] } {
  const current = list.filter((n) => !hasEnded(n, today)).sort((a, b) => a.fromDate.localeCompare(b.fromDate) || a.createdAt.localeCompare(b.createdAt));
  const ended = list.filter((n) => hasEnded(n, today)).sort((a, b) => b.untilDate.localeCompare(a.untilDate));
  return { current, ended };
}

export type Range = { from: string | null; until: string | null };

/**
 * Range picker taps: the first tap is From, the second Until (swapped when it is earlier), a
 * third starts a new range.
 */
export function tapRange(r: Range, day: string): Range {
  if (r.from && !r.until) return day < r.from ? { from: day, until: r.from } : { from: r.from, until: day };
  return { from: day, until: null };
}
