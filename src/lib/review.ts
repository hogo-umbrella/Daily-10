// Pure rules for the weekly review (docs/01-product-spec.md "Weekly review",
// docs/07-weekly-review-notes.md, docs/05 items 10–12 and 14):
// - when the bar on Today shows, and what it says;
// - which week the review is about and which tasks are in it;
// - the habit review rows (dots and "6/7") and the week's score and colour.
import { addDays, fromDateKey, isoWeekday, weekStart } from './dates';
import { parseTime, scoreColour, type ReviewSetting } from './reminders';
import type { RhythmType, Task } from './types';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WEEKDAY_BUTTONS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The bar shows this long after it appeared (two days: Sunday 10:00 → Tuesday 10:00). */
export const BAR_HOURS = 48;

// ---------- the bar on Today ----------

/** The review moment of the week that starts on `monday`: the set day at the set time. */
export function reviewMoment(monday: string, s: Pick<ReviewSetting, 'weekday' | 'time'>): Date {
  const t = parseTime(s.time) ?? { h: 10, m: 0 };
  const d = fromDateKey(addDays(monday, s.weekday - 1));
  d.setHours(t.h, t.m, 0, 0);
  return d;
}

export type BarRow = { week_start: string; shown_at: string | null; dismissed_at: string | null };

export type ReviewBarState = {
  /** Monday of the week the bar is about. */
  weekStart: string;
  text: 'This week is ready to review' | 'Last week is ready to review';
  appearedAt: Date;
  removeAt: Date;
};

/**
 * The bar on Today, or null. Only with Remind me on; from the set day and time until two days
 * later. On the review day's own week it says "This week…", from Monday "Last week…".
 * A swipe (dismissed_at) removes it for that week; a reviewed week has no bar.
 */
export function reviewBar(
  now: Date,
  s: ReviewSetting,
  opts: { bars: BarRow[]; reviewed: Set<string> },
): ReviewBarState | null {
  if (!s.remind_me) return null;
  const toKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = toKey(now);
  const thisMonday = weekStart(today);
  // The latest moment that has passed: this week's, or else last week's.
  let monday = thisMonday;
  let moment = reviewMoment(monday, s);
  if (moment > now) {
    monday = addDays(thisMonday, -7);
    moment = reviewMoment(monday, s);
  }
  const removeAt = new Date(moment.getTime() + BAR_HOURS * 3_600_000);
  if (now < moment || now >= removeAt) return null;
  if (opts.reviewed.has(monday)) return null;
  if (opts.bars.some((b) => b.week_start === monday && b.dismissed_at)) return null;
  return {
    weekStart: monday,
    text: monday === thisMonday ? 'This week is ready to review' : 'Last week is ready to review',
    appearedAt: moment,
    removeAt,
  };
}

/**
 * The week Menu → Weekly review opens: this week from the review day on (Sunday: Monday to
 * Sunday is this week), before it the last finished week.
 */
export function reviewWeekFor(today: string, reviewWeekday: number): string {
  const monday = weekStart(today);
  return isoWeekday(today) >= reviewWeekday ? monday : addDays(monday, -7);
}

// ---------- the tasks ----------

/**
 * Tasks not done (docs/05 item 10): open tasks on Next whose came_from_date falls in the
 * reviewed week, oldest first. Tasks already put on a day are left out.
 */
export function tasksForReview<T extends Task>(tasks: T[], monday: string): T[] {
  const sunday = addDays(monday, 6);
  return tasks
    .filter(
      (t) =>
        t.list === 'next' && !t.done && !t.deleted_at && !!t.came_from_date &&
        t.came_from_date >= monday && t.came_from_date <= sunday,
    )
    .sort((a, b) => a.came_from_date!.localeCompare(b.came_from_date!) || a.position - b.position);
}

/** "Was on Wednesday". */
export function wasOnText(dateKey: string): string {
  return `Was on ${WEEKDAY_FULL[isoWeekday(dateKey) - 1]}`;
}

/** A day button (Mon … Sun) puts the task on the next such day, today included. */
export function dayButtonDate(today: string, weekday: number): string {
  const diff = (weekday - isoWeekday(today) + 7) % 7;
  return addDays(today, diff);
}

/** "15 to 21 March", or "29 March to 4 April" across two months. */
export function reviewRangeText(monday: string): string {
  const sunday = addDays(monday, 6);
  const [, m1, d1] = monday.split('-').map(Number);
  const [, m2, d2] = sunday.split('-').map(Number);
  if (m1 === m2) return `${d1} to ${d2} ${MONTHS[m2 - 1]}`;
  return `${d1} ${MONTHS[m1 - 1]} to ${d2} ${MONTHS[m2 - 1]}`;
}

// ---------- habit review ----------

export type ReviewHabit = { id: string; name: string; rhythm_type: RhythmType; times_per_week: number | null };
/** A habit line of the week (deleted lines are left out before this). */
export type ReviewLine = { habit_id: string; date: string; done: boolean; skipped: boolean };
export type DayDot = 'done' | 'missed' | 'none';
export type Colour = 'green' | 'orange' | 'red';

export type HabitReviewRow = {
  habitId: string;
  name: string;
  /** Monday … Sunday: filled (done), ring (missed), faint (not planned / not yet). */
  days: DayDot[];
  done: number;
  planned: number;
  colour: Colour;
};

/**
 * One row per habit that had a line that week, in the given (set) order.
 * - Only the days the habit was active count (docs/05 item 12): a habit line exists only on
 *   days the habit was due and active, so the lines decide.
 * - "Not today" lines are faint and not counted. Open lines from today on are not counted yet.
 * - Every day / set days: planned = lines on the card, done = lines ticked.
 * - Times a week: planned = goal × active days ÷ 7, rounded down (docs/05 item 1); a day with
 *   no line because the goal was already reached is an active day. An open line is a miss
 *   only once the goal could no longer be reached that week; before that it was simply a
 *   day it was not done (faint), as the line stays on the card until the count is reached.
 */
export function habitReview(habits: ReviewHabit[], lines: ReviewLine[], monday: string, today: string): HabitReviewRow[] {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const rows: HabitReviewRow[] = [];
  for (const h of habits) {
    const mine = lines.filter((l) => l.habit_id === h.id && l.date >= days[0] && l.date <= days[6]);
    if (mine.length === 0) continue;
    const byDay = days.map((d) => mine.find((l) => l.date === d));
    const dots: DayDot[] = byDay.map((l) => (l?.done ? 'done' : 'none'));
    const done = mine.filter((l) => l.done).length;
    let planned = 0;

    if (h.rhythm_type === 'times_per_week') {
      const goal = Math.max(1, h.times_per_week ?? 1);
      let doneBefore = 0;
      let active = 0;
      byDay.forEach((l, i) => {
        if (days[i] <= today && (l || doneBefore >= goal)) active += 1;
        if (l?.done) doneBefore += 1;
      });
      planned = active >= 7 ? goal : Math.floor((goal * active) / 7);
      let doneSoFar = 0;
      byDay.forEach((l, i) => {
        if (!l) return;
        if (l.done) {
          doneSoFar += 1;
          return;
        }
        if (l.skipped || days[i] >= today) return;
        const daysLeft = 6 - i;
        if (planned - doneSoFar > daysLeft) dots[i] = 'missed';
      });
    } else {
      byDay.forEach((l, i) => {
        if (!l || l.skipped) return;
        if (l.done) planned += 1;
        else if (days[i] < today) {
          planned += 1;
          dots[i] = 'missed';
        }
      });
    }
    const counted = Math.min(done, planned);
    rows.push({ habitId: h.id, name: h.name, days: dots, done, planned, colour: scoreColour(counted, planned) });
  }
  return rows;
}

/** Colour of a stored score (null = nothing planned = green). */
export function colourForScore(score: number | null): Colour {
  if (score == null) return 'green';
  return score >= 0.7 ? 'green' : score >= 0.5 ? 'orange' : 'red';
}

/**
 * The week's score (stored as weekly_review.week_score): habit lines done ÷ planned over the
 * week, each habit counted up to its own goal; colour by the on-schedule rule.
 */
export function weekScore(rows: { done: number; planned: number }[]): {
  done: number;
  planned: number;
  score: number | null;
  colour: Colour;
} {
  const planned = rows.reduce((a, r) => a + r.planned, 0);
  const done = rows.reduce((a, r) => a + Math.min(r.done, r.planned), 0);
  return { done, planned, score: planned > 0 ? done / planned : null, colour: scoreColour(done, planned) };
}
