// Pure rules for Progress (docs/06-progress.md, docs/05 items 1–9, 15, 16):
// strength, levels, "second nature in about n weeks", the strength trend, habit lines planned
// up to now, the on-schedule colours, week squares, runs, the planned-tasks rule, ISO weeks,
// the tree-ring drawing, the Moment bar and milestones. No database here.
import { addDays, isoWeekday, weekStart } from './dates';
import { scoreColour } from './reminders';
import type { RhythmType } from './types';

export type Colour = 'green' | 'orange' | 'red';

/** A habit as Progress needs it. */
export type PHabit = {
  id: string;
  resolution_id: string;
  rhythm_type: RhythmType;
  times_per_week: number | null;
  weekdays: number[];
  /** Counted now: the habit and its resolution are active (a paused habit is not counted). */
  active: boolean;
  /** First day the habit counts (its valid_from, not before the app's first day). */
  start: string;
};

/** A habit line on a card (deleted lines are left out before this). */
export type PLine = { habit_id: string; date: string; done: boolean; skipped: boolean };

// ---------------------------------------------------------------------------------------
// Strength

/** f for a daily habit (docs/06: "f ≈ 0.05 for daily habits"). */
export const DAILY_F = 0.05;

/** Habit lines a week for this rhythm (also the habit's weight in its resolution). */
export function dueDaysPerWeek(h: Pick<PHabit, 'rhythm_type' | 'times_per_week' | 'weekdays'>): number {
  if (h.rhythm_type === 'times_per_week') return Math.min(7, Math.max(1, h.times_per_week ?? 1));
  if (h.rhythm_type === 'set_days') return Math.max(1, h.weekdays.length);
  return 7;
}

/**
 * f scaled to the rhythm: a habit with k due days a week moves as much per week as a daily
 * habit does, so (1 − f)^k = (1 − 0.05)^7.
 */
export function strengthFactor(perWeek: number): number {
  return 1 - (1 - DAILY_F) ** (7 / Math.max(1, perWeek));
}

/** strength = strength × (1 − f) + (done ? 100 × f : 0). */
export function smooth(s: number, done: boolean, f: number): number {
  return s * (1 - f) + (done ? 100 * f : 0);
}

type StrengthEvent = { date: string; done: boolean };

function isDue(h: PHabit, d: string): boolean {
  if (!h.active || d < h.start) return false;
  if (h.rhythm_type === 'set_days') return h.weekdays.includes(isoWeekday(d));
  return true;
}

/**
 * The habit's strength updates in date order.
 * - Every day / set days: each passed, planned line is one update (done or missed). Today's line
 *   counts only once ticked. "Not today" lines and days without a line leave it unchanged.
 * - Times a week: each tick (up to the week's goal) is a done update on its day; when the week is
 *   over, the goal not met is that many missed updates on its Sunday.
 */
function strengthEvents(h: PHabit, lines: PLine[], today: string): StrengthEvent[] {
  const mine = lines.filter((l) => l.habit_id === h.id && l.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (h.rhythm_type !== 'times_per_week') {
    const out: StrengthEvent[] = [];
    for (const l of mine) {
      if (l.skipped) continue;
      if (l.date < today) out.push({ date: l.date, done: l.done });
      else if (l.done) out.push({ date: l.date, done: true });
    }
    return out;
  }
  if (mine.length === 0) return [];
  const out: StrengthEvent[] = [];
  const thisMonday = weekStart(today);
  for (let monday = weekStart(mine[0].date); monday <= thisMonday; monday = addDays(monday, 7)) {
    const w = habitWeek(h, mine, monday, today);
    const sunday = addDays(monday, 6);
    const ticks = mine.filter((l) => l.done && l.date >= monday && l.date <= sunday);
    const ups = Math.min(ticks.length, w.plannedFull);
    ticks.slice(0, ups).forEach((l) => out.push({ date: l.date, done: true }));
    if (sunday < today) for (let i = ups; i < w.plannedFull; i++) out.push({ date: sunday, done: false });
  }
  return out;
}

/** Strength (0–100) of one habit at the end of day `at` (at ≤ today). */
export function habitStrengthAt(h: PHabit, lines: PLine[], today: string, at: string): number {
  const f = strengthFactor(dueDaysPerWeek(h));
  let s = 0;
  for (const e of strengthEvents(h, lines, today)) {
    if (e.date > at) break;
    s = smooth(s, e.done, f);
  }
  return s;
}

/** Strength at several days at once (same order as `at`). */
export function habitStrengthsAt(h: PHabit, lines: PLine[], today: string, at: string[]): number[] {
  const f = strengthFactor(dueDaysPerWeek(h));
  const events = strengthEvents(h, lines, today);
  return at.map((day) => {
    let s = 0;
    for (const e of events) {
      if (e.date > day) break;
      s = smooth(s, e.done, f);
    }
    return s;
  });
}

/** Habits that count for a resolution's strength: the active ones (all of them if none is). */
function countedHabits(habits: PHabit[]): PHabit[] {
  const active = habits.filter((h) => h.active);
  return active.length ? active : habits;
}

/**
 * A resolution's strength: the average of its habits' strengths, weighted by how many habit
 * lines each has a week (docs/05 item 3). Paused habits are not counted.
 */
export function resolutionStrengthAt(habits: PHabit[], lines: PLine[], today: string, at: string): number {
  return resolutionStrengthsAt(habits, lines, today, [at])[0];
}

export function resolutionStrengthsAt(habits: PHabit[], lines: PLine[], today: string, at: string[]): number[] {
  const counted = countedHabits(habits);
  const series = counted.map((h) => ({ w: dueDaysPerWeek(h), s: habitStrengthsAt(h, lines, today, at), start: h.start }));
  return at.map((day, i) => {
    const live = series.filter((x) => x.start <= day);
    const total = live.reduce((a, x) => a + x.w, 0);
    if (!total) return 0;
    return live.reduce((a, x) => a + x.w * x.s[i], 0) / total;
  });
}

// ---------------------------------------------------------------------------------------
// Levels, trend, "second nature in about n weeks"

export const LEVELS = ['Starting', 'Building', 'Steady', 'Second nature'] as const;
export type LevelName = (typeof LEVELS)[number];

/** Level of the shown (rounded) strength: 0–24, 25–49, 50–79, 80–100. */
export function levelIndex(strength: number): 0 | 1 | 2 | 3 {
  const s = Math.round(strength);
  if (s >= 80) return 3;
  if (s >= 50) return 2;
  if (s >= 25) return 1;
  return 0;
}

export function levelName(strength: number): LevelName {
  return LEVELS[levelIndex(strength)];
}

export type Trend = { colour: Colour; arrow: '↑' | '→' | '↘'; downWeeks: 0 | 1 | 2 };

/**
 * Strength trend from the strength at the end of each of the last weeks (oldest first):
 * e3 three Sundays ago, e2 two Sundays ago, e1 last Sunday. Compared as shown (rounded).
 */
export function strengthTrend(e3: number, e2: number, e1: number): Trend {
  const [a, b, c] = [Math.round(e3), Math.round(e2), Math.round(e1)];
  if (c < b) return b < a ? { colour: 'red', arrow: '↘', downWeeks: 2 } : { colour: 'orange', arrow: '↘', downWeeks: 1 };
  return { colour: 'green', arrow: c > b ? '↑' : '→', downWeeks: 0 };
}

/**
 * "Second nature in about n weeks": days until strength reaches 80 at the pace of the last
 * 4 weeks, in whole weeks (at least 1). Null when already there, when strength is flat or going
 * down, or when it would take more than 3 months.
 */
export function secondNatureWeeks(now: number, fourWeeksAgo: number): number | null {
  if (Math.round(now) >= 80) return null;
  const perDay = (now - fourWeeksAgo) / 28;
  if (perDay <= 0) return null;
  const days = (80 - now) / perDay;
  if (days > 91) return null;
  return Math.max(1, Math.round(days / 7));
}

/** Words next to the level on the resolution screen. */
export function trendWords(level: LevelName, t: Trend): string {
  if (t.downWeeks === 2) return `${level}, lower two weeks in a row`;
  if (t.downWeeks === 1) return `${level}, a little lower than last week`;
  if (t.arrow === '→') return `${level}, and holding`;
  return `${level}, and getting stronger`;
}

/** "Strength 70. Second nature in about 3 weeks." */
export function strengthLine(strength: number, weeks: number | null): string {
  const s = `Strength ${Math.round(strength)}.`;
  if (weeks == null) return s;
  return `${s} Second nature in about ${weeks} ${weeks === 1 ? 'week' : 'weeks'}.`;
}

// ---------------------------------------------------------------------------------------
// ISO weeks and months

/** The month a week belongs to: the month of its Thursday (docs/05 item 5). */
export function weekMonth(monday: string): { year: number; month: number } {
  const [y, m] = addDays(monday, 3).split('-').map(Number);
  return { year: y, month: m };
}

/** Mondays of the weeks whose Thursday is in this month (4 or 5). */
export function mondaysOfMonth(year: number, month: number): string[] {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const out: string[] = [];
  for (let m = weekStart(first); ; m = addDays(m, 7)) {
    const wm = weekMonth(m);
    if (wm.year > year || (wm.year === year && wm.month > month)) break;
    if (wm.year === year && wm.month === month) out.push(m);
  }
  return out;
}

/** Mondays of the ISO year's weeks (Thursday in the year): 52 or 53. */
export function mondaysOfIsoYear(year: number): string[] {
  const out: string[] = [];
  for (let m = weekStart(`${year}-01-04`); weekMonth(m).year === year; m = addDays(m, 7)) out.push(m);
  return out;
}

/** Quarter row (0 = Jan – Mar … 3 = Oct – Dec) of a week, by its Thursday. */
export function quarterOf(monday: string): number {
  return Math.floor((weekMonth(monday).month - 1) / 3);
}

export const QUARTER_LABELS = ['Jan – Mar', 'Apr – Jun', 'Jul – Sep', 'Oct – Dec'];

// ---------------------------------------------------------------------------------------
// Habit lines planned, per week

export type HabitWeek = {
  /** Ticks this week (up to today). */
  done: number;
  /** Planned from Monday up to now (today's open line not yet). */
  plannedSoFar: number;
  /** Planned over the whole week (the "of 29" number). */
  plannedFull: number;
  /** The habit had a line this week. */
  hasLines: boolean;
};

/**
 * One habit in one week.
 * - Every day / set days: passed days count their planned lines ("Not today" lines do not);
 *   today counts once ticked; days still to come count when the habit is due on them.
 * - Times a week: planned so far = goal × days passed ÷ 7, rounded down, today included
 *   (docs/05 item 1); only days the habit was active count (a day after the goal was met is
 *   active). The whole week plans the goal.
 */
export function habitWeek(h: PHabit, lines: PLine[], monday: string, today: string): HabitWeek {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const mine = lines.filter((l) => l.habit_id === h.id && l.date >= days[0] && l.date <= days[6]);
  const byDay = days.map((d) => mine.find((l) => l.date === d));
  let done = 0;
  let so = 0;
  let full = 0;
  if (h.rhythm_type === 'times_per_week') {
    const goal = dueDaysPerWeek(h);
    let activeSo = 0;
    let activeFull = 0;
    days.forEach((d, i) => {
      const l = byDay[i];
      let active: boolean;
      if (d <= today) active = !!l || (d >= h.start && (done >= goal || (d === today && h.active)));
      else active = !!l || (h.active && d >= h.start);
      if (active) {
        activeFull += 1;
        if (d <= today) activeSo += 1;
      }
      if (l?.done && d <= today) done += 1;
    });
    so = activeSo >= 7 ? goal : Math.floor((goal * activeSo) / 7);
    full = activeFull >= 7 ? goal : Math.floor((goal * activeFull) / 7);
  } else {
    days.forEach((d, i) => {
      const l = byDay[i];
      if (d < today) {
        if (l && !l.skipped) {
          so += 1;
          full += 1;
          if (l.done) done += 1;
        }
      } else if (d === today) {
        if (l) {
          if (l.skipped) return;
          full += 1;
          if (l.done) {
            so += 1;
            done += 1;
          }
        } else if (isDue(h, d)) full += 1;
      } else if (l ? !l.skipped : isDue(h, d)) full += 1;
    });
  }
  return { done, plannedSoFar: so, plannedFull: full, hasLines: mine.length > 0 };
}

export type Totals = { done: number; plannedSoFar: number; plannedFull: number; colour: Colour };

/**
 * Habit lines of a week for a set of habits: ticks (each habit up to its goal for the week),
 * planned so far and planned over the whole week; colour by the on-schedule rule.
 */
export function weekTotals(habits: PHabit[], lines: PLine[], monday: string, today: string): Totals {
  let done = 0;
  let so = 0;
  let full = 0;
  for (const h of habits) {
    const w = habitWeek(h, lines, monday, today);
    done += Math.min(w.done, w.plannedFull);
    so += w.plannedSoFar;
    full += w.plannedFull;
  }
  return { done, plannedSoFar: so, plannedFull: full, colour: scoreColour(done, so) };
}

/** Screen-reader words for a colour. */
export function colourWords(c: Colour): string {
  return c === 'green' ? 'on track' : c === 'orange' ? 'a bit behind' : 'behind';
}

// ---------------------------------------------------------------------------------------
// Week squares and runs

/** green = goals met, partly = light green, empty = not done, future = dashed, none = left out. */
export type WeekSquare = 'green' | 'partly' | 'empty' | 'future' | 'none';

/**
 * The square of one week for a resolution (docs/05 item 4): green when every habit met its
 * weekly goal; light green when at least one line was done; empty when none. Weeks still to
 * come are dashed (the current week too, until something is done). Weeks before the habits
 * existed are left out.
 */
export function weekSquare(habits: PHabit[], lines: PLine[], monday: string, today: string): WeekSquare {
  if (monday > today) return habits.some((h) => addDays(monday, 6) >= h.start) ? 'future' : 'none';
  const current = addDays(monday, 6) >= today;
  const weeks = habits.map((h) => habitWeek(h, lines, monday, today)).filter((w) => w.hasLines || w.plannedFull > 0);
  if (weeks.length === 0) return current ? 'future' : 'none';
  const planned = weeks.reduce((a, w) => a + w.plannedFull, 0);
  const done = weeks.reduce((a, w) => a + w.done, 0);
  const met = planned > 0 && weeks.every((w) => w.done >= w.plannedFull);
  if (met) return 'green';
  if (done > 0) return 'partly';
  return current ? 'future' : 'empty';
}

/**
 * Runs from the week squares, oldest first, the last one being the current week (docs/05
 * item 7): weeks in a row with the goal met. A partly or empty week ends a run; weeks left
 * out are skipped. The current week counts once its goal is met and does not end the run
 * before that. Best run never goes down (`storedBest` is the best ever kept).
 */
export function runs(squares: WeekSquare[], storedBest = 0): { current: number; best: number; bestBefore: number } {
  const list = [...squares];
  const last = list[list.length - 1];
  if (last !== undefined && last !== 'green') list.pop();
  // All runs, oldest first.
  const all: number[] = [];
  let run = 0;
  for (const s of list) {
    if (s === 'none') continue;
    if (s === 'green') run += 1;
    else {
      if (run) all.push(run);
      run = 0;
    }
  }
  const current = run;
  const before = Math.max(0, ...all);
  return { current, best: Math.max(storedBest, before, current), bestBefore: before };
}

// ---------------------------------------------------------------------------------------
// Tasks (every line on the card)

export type PTask = {
  list: 'day' | 'next' | 'someday';
  date: string | null;
  came_from_date: string | null;
  done: boolean;
  deleted: boolean;
  skipped: boolean;
};

/**
 * Tasks done and planned in [from, to] (docs/05 item 2): a line counts as planned for the day
 * it was on the card at midnight, done or not (an unfinished one is on Next with that day as
 * came_from_date). Deleted lines and "Not today" lines do not count; a moved task counts on the
 * day it ends up. Planned so far leaves out today's open lines; the total adds them and the
 * lines already on later days.
 */
export function countTasks(rows: PTask[], from: string, to: string, today: string): { done: number; plannedSoFar: number; total: number } {
  let done = 0;
  let so = 0;
  let later = 0;
  for (const r of rows) {
    if (r.deleted || r.skipped) continue;
    if (r.list === 'day') {
      if (!r.date || r.date < from || r.date > to) continue;
      if (r.date < today || (r.date === today && r.done)) {
        so += 1;
        if (r.done) done += 1;
      } else later += 1;
    } else if (r.came_from_date && r.came_from_date >= from && r.came_from_date <= to && r.came_from_date < today) {
      so += 1;
    }
  }
  return { done, plannedSoFar: so, total: so + later };
}

/**
 * Habit lines still to come in [from, to] on days after today that have no line yet: due days
 * of every-day and set-days habits; for times-a-week habits what is left of the week's goal.
 */
export function predictedHabitLines(habits: PHabit[], lines: PLine[], from: string, to: string, today: string): number {
  let n = 0;
  const firstFuture = addDays(today, 1) > from ? addDays(today, 1) : from;
  if (firstFuture > to) return 0;
  for (const h of habits) {
    if (!h.active) continue;
    const mine = lines.filter((l) => l.habit_id === h.id);
    const has = new Set(mine.map((l) => l.date));
    if (h.rhythm_type !== 'times_per_week') {
      for (let d = firstFuture; d <= to; d = addDays(d, 1)) if (!has.has(d) && isDue(h, d)) n += 1;
      continue;
    }
    const goal = dueDaysPerWeek(h);
    for (let monday = weekStart(firstFuture); monday <= to; monday = addDays(monday, 7)) {
      const sunday = addDays(monday, 6);
      const lo = firstFuture > monday ? firstFuture : monday;
      const hi = to < sunday ? to : sunday;
      let futureDays = 0;
      for (let d = lo; d <= hi; d = addDays(d, 1)) if (d >= h.start && !has.has(d)) futureDays += 1;
      if (!futureDays) continue;
      if (monday <= today) {
        const week = mine.filter((l) => l.date >= monday && l.date <= today);
        const ticked = week.filter((l) => l.done).length;
        const openToday = week.some((l) => l.date === today && !l.done && !l.skipped) ? 1 : 0;
        n += Math.min(futureDays, Math.max(0, goal - ticked - openToday));
      } else {
        n += futureDays >= 7 ? goal : Math.floor((goal * futureDays) / 7);
      }
    }
  }
  return n;
}

// ---------------------------------------------------------------------------------------
// Tree rings

export type Band = { inner: number; outer: number };

/** Month: all weeks equally wide, from the centre to R. */
export function monthBands(n: number, R: number): Band[] {
  const w = R / Math.max(1, n);
  return Array.from({ length: n }, (_, i) => ({ inner: i * w, outer: (i + 1) * w }));
}

/** Year: widths grow towards the outside, weight 0.3 + 1.3 × (i ÷ (n−1))². */
export function yearBands(n: number, R: number): Band[] {
  if (n <= 0) return [];
  if (n === 1) return [{ inner: 0, outer: R }];
  const weights = Array.from({ length: n }, (_, i) => 0.3 + 1.3 * (i / (n - 1)) ** 2);
  const sum = weights.reduce((a, x) => a + x, 0);
  const out: Band[] = [];
  let r = 0;
  for (const w of weights) {
    const next = r + (R * w) / sum;
    out.push({ inner: r, outer: next });
    r = next;
  }
  return out;
}

/** Year circle: 30% of full size in week 1, full size in week 52. */
export function yearRadius(weekNumber: number, fullR: number): number {
  const t = Math.min(1, Math.max(0, (weekNumber - 1) / 51));
  return fullR * (0.3 + 0.7 * t);
}

/** Gap between weeks: 1.5 px, at most 25% of the band. */
export function bandGap(b: Band): number {
  return Math.min(1.5, 0.25 * (b.outer - b.inner));
}

/** The centre week is a filled disc; each next week a band (stroke) around it. */
export function drawBand(b: Band, index: number): { kind: 'disc'; r: number } | { kind: 'ring'; r: number; width: number } {
  const gap = bandGap(b);
  if (index === 0) return { kind: 'disc', r: b.outer - gap / 2 };
  return { kind: 'ring', r: (b.inner + b.outer) / 2, width: b.outer - b.inner - gap };
}

// ---------------------------------------------------------------------------------------
// Moments and milestones

/** The Moment bar shows for two seconds. */
export const MOMENT_MS = 2000;
/** Unticked and ticked again within a minute: no second bar. */
export const MOMENT_REPEAT_MS = 60_000;

export function shouldShowMoment(lastShownAt: number | undefined, now: number): boolean {
  return lastShownAt == null || now - lastShownAt > MOMENT_REPEAT_MS;
}

/** "Move · 87 times this year" / "Strength 70 → 71". */
export function momentText(resolution: string, yearCount: number, before: number, after: number): { title: string; sub: string } {
  return {
    title: `${resolution} · ${yearCount} ${yearCount === 1 ? 'time' : 'times'} this year`,
    sub: `Strength ${Math.round(before)} → ${Math.round(after)}`,
  };
}

export type MilestoneKind = 'level' | 'best_run' | 'first_full_week';
export type Milestone = { kind: MilestoneKind; value: number };

/**
 * Real milestones only (docs/05 item 9): a new level reached (Building, Steady, Second nature),
 * a new best run (2 weeks or more), the first fully green week. Each once; never for going down.
 */
export function newMilestones(
  a: { level: number; currentRun: number; bestBefore: number; anyGreenWeek: boolean },
  stored: Milestone[],
): Milestone[] {
  const out: Milestone[] = [];
  const maxOf = (k: MilestoneKind) => Math.max(0, ...stored.filter((m) => m.kind === k).map((m) => m.value));
  if (a.level >= 1 && a.level > maxOf('level')) out.push({ kind: 'level', value: a.level });
  if (a.anyGreenWeek && !stored.some((m) => m.kind === 'first_full_week')) out.push({ kind: 'first_full_week', value: 1 });
  if (a.currentRun >= 2 && a.currentRun > Math.max(a.bestBefore, maxOf('best_run'))) out.push({ kind: 'best_run', value: a.currentRun });
  return out;
}

/** Words on the milestone card. */
export function milestoneText(kind: MilestoneKind, value: number, resolution: string): { title: string } {
  if (kind === 'level') {
    const level = LEVELS[Math.min(3, Math.max(1, value))];
    if (value >= 3) return { title: `Second nature. ${resolution} is part of who you are now.` };
    return { title: `${level}. A new level for ${resolution}.` };
  }
  if (kind === 'best_run') return { title: `Best run: ${value} weeks in a row.` };
  return { title: `A full week. Every goal of ${resolution} met.` };
}
