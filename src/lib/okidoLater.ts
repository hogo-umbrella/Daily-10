// Okido on Later and on the project card (phase 3: items A5, A6, 7, 9, 13, 14).
// Pure rules only, so they can be tested without React Native. Texts from design/okido/okido-lines.json.
import { daysBetween, toDateKey } from './dates';
import { fillLine, OKIDO_LIMITS } from './okido';
import { numberWord } from './okidoToday';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const OKIDO_LATER = {
  reviewCleared: 'Nothing has waited over a week.',
  nextEmpty: { title: 'Next is empty', subtext: 'Nothing is waiting for you.' },
  somedayEmpty: {
    title: 'Nothing parked yet',
    subtext: 'Ideas without a date wait here until you are ready for them.',
    action: 'Add to Someday',
  },
  standingStill: 'No step ticked in three weeks.',
  parked: '{task}, parked since {month}.',
  pickUp: 'Pick up',
  /** Item 8, worded by the owner (12 Dec 2026): close it, or add a step. */
  projectDone: { subtext: 'Close the project, or add a step?', close: 'Close project', addStep: 'Add a step' },
} as const;

/** Item 8: every step of the project is ticked (and there is at least one). */
export function allStepsDone(steps: readonly { done: boolean }[]): boolean {
  return steps.length > 0 && steps.every((s) => s.done);
}

/** Item 8's title: "All seven steps done." ("The step is done." for one). */
export function projectDoneTitle(n: number): string {
  return n === 1 ? 'The step is done.' : `All ${numberWord(n)} steps done.`;
}

/** Item 13: three weeks without a ticked step. */
export const STANDING_STILL_DAYS = 21;
/** Item 14: six months or longer in Someday. */
export const PARKED_MONTHS = 6;

/** The local date key of an ISO timestamp. */
function dayOf(iso: string): string {
  return toDateKey(new Date(iso));
}

/**
 * Item 7: whether the "Nothing has waited over a week." line shows in place of the Review row.
 * It turns on when the row goes from some tasks to none (all handled), and off as soon as the
 * row is back. Leaving the Later screen resets it (the screen does that).
 */
export function reviewClearedNow(prevCount: number, count: number, wasCleared: boolean): boolean {
  if (count > 0) return false;
  if (prevCount > 0) return true;
  return wasCleared;
}

/**
 * Item 13: a project stands still when it has open steps and no step was ticked for three
 * weeks (21 days or more). Without any ticked step, the day the project was made counts.
 */
export function projectStandsStill(
  a: { createdAt: string; lastTickedAt: string | null; openSteps: number },
  today: string,
): boolean {
  if (a.openSteps <= 0) return false;
  const since = dayOf(a.lastTickedAt ?? a.createdAt);
  return daysBetween(since, today) >= STANDING_STILL_DAYS;
}

/** Six calendar months before a day (the 31st falls back to the month's last day). */
export function monthsBefore(today: string, months: number): string {
  const [y, m, d] = today.split('-').map(Number);
  const total = y * 12 + (m - 1) - months;
  const year = Math.floor(total / 12);
  const month = total % 12;
  const last = new Date(year, month + 1, 0).getDate();
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

type ParkedTask = { id: string; text: string; someday_since?: string | null };

/**
 * Item 14: the task that has been in Someday the longest, if that is six months or longer.
 * Tasks without a date into Someday are left out.
 */
export function oldestParked<T extends ParkedTask>(tasks: T[], today: string): T | null {
  const limit = monthsBefore(today, PARKED_MONTHS);
  let oldest: T | null = null;
  for (const t of tasks) {
    if (!t.someday_since) continue;
    if (!oldest || t.someday_since < (oldest.someday_since as string)) oldest = t;
  }
  if (!oldest) return null;
  return dayOf(oldest.someday_since as string) <= limit ? oldest : null;
}

/** "Learn to sail, parked since June." Month name only; the task name shortens to fit 32. */
export function parkedLine(text: string, since: string): string {
  const month = MONTHS[new Date(since).getMonth()];
  return fillLine(OKIDO_LATER.parked, { task: text, month }, OKIDO_LIMITS.withAction);
}
