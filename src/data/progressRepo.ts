// Reads for the Progress tab, the resolution screen, the Moment bar and milestones.
// Nothing here is stored except milestones (shown once): strength, levels, rings, runs and
// counts are always computed from the tasks with the pure rules in src/lib/progress.ts.
import { addDays, weekStart } from '@/lib/dates';
import {
  countTasks,
  levelIndex,
  levelName,
  mondaysOfIsoYear,
  mondaysOfMonth,
  newMilestones,
  predictedHabitLines,
  quarterOf,
  QUARTER_LABELS,
  resolutionStrengthsAt,
  runs,
  secondNatureWeeks,
  strengthTrend,
  trendWords,
  weekSquare,
  weekTotals,
  yearRadius,
  type Colour,
  type LevelName,
  type Milestone,
  type MilestoneKind,
  type PHabit,
  type PLine,
  type PTask,
  type Trend,
  type WeekSquare,
} from '@/lib/progress';
import { isoWeekNumber, scoreColour } from '@/lib/reminders';
import type { RhythmType } from '@/lib/types';
import { getDb, newId, nowIso } from './db';
import { firstDay, getMeta, setMeta } from './repo';

export type Period = 'Week' | 'Month' | 'Year';

type ResRow = { id: string; name: string; status: string; position: number };
type HabitRowLite = {
  id: string;
  resolution_id: string;
  rhythm_type: RhythmType;
  times_per_week: number | null;
  weekdays: string;
  status: string;
  valid_from: string;
};

type World = {
  today: string;
  first: string;
  resolutions: ResRow[];
  habits: PHabit[];
  lines: PLine[];
};

/** Everything Progress reads: resolutions shown (active and paused), their habits and habit lines. */
function load(today: string): World {
  const d = getDb();
  const first = firstDay(today);
  const resolutions = d.getAllSync<ResRow>(
    `SELECT id, name, status, position FROM resolution WHERE status IN ('active', 'paused') ORDER BY position, created_at`,
  );
  const resStatus = new Map(resolutions.map((r) => [r.id, r.status]));
  const habits: PHabit[] = d
    .getAllSync<HabitRowLite>(
      'SELECT id, resolution_id, rhythm_type, times_per_week, weekdays, status, valid_from FROM habit ORDER BY position',
    )
    .filter((h) => resStatus.has(h.resolution_id))
    .map((h) => ({
      id: h.id,
      resolution_id: h.resolution_id,
      rhythm_type: h.rhythm_type,
      times_per_week: h.times_per_week,
      weekdays: JSON.parse(h.weekdays || '[]'),
      active: h.status === 'active' && resStatus.get(h.resolution_id) === 'active',
      start: h.valid_from > first ? h.valid_from : first,
    }));
  const ids = new Set(habits.map((h) => h.id));
  const lines: PLine[] = d
    .getAllSync<{ habit_id: string; date: string; done: number; skipped: number }>(
      `SELECT habit_id, date, done, skipped FROM task
       WHERE habit_id IS NOT NULL AND list = 'day' AND deleted_at IS NULL AND date IS NOT NULL AND date <= ?`,
      addDays(today, 7),
    )
    .filter((l) => ids.has(l.habit_id))
    .map((l) => ({ habit_id: l.habit_id, date: l.date, done: !!l.done, skipped: !!l.skipped }));
  return { today, first, resolutions, habits, lines };
}

function periodRange(period: Period, today: string): { from: string; to: string } {
  const [y, m] = today.split('-').map(Number);
  if (period === 'Week') {
    const from = weekStart(today);
    return { from, to: addDays(from, 6) };
  }
  if (period === 'Month') {
    const from = `${y}-${String(m).padStart(2, '0')}-01`;
    const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
    return { from, to: addDays(nextMonth, -1) };
  }
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

function taskRows(from: string, to: string): PTask[] {
  return getDb()
    .getAllSync<{ list: PTask['list']; date: string | null; came_from_date: string | null; done: number; deleted_at: string | null; skipped: number }>(
      `SELECT list, date, came_from_date, done, deleted_at, skipped FROM task
       WHERE (list = 'day' AND date >= ? AND date <= ?) OR (came_from_date >= ? AND came_from_date <= ? AND list <> 'day')`,
      from, to, from, to,
    )
    .map((r) => ({ list: r.list, date: r.date, came_from_date: r.came_from_date, done: !!r.done, deleted: !!r.deleted_at, skipped: !!r.skipped }));
}

// ---------- per resolution ----------

export type ResolutionState = {
  id: string;
  name: string;
  paused: boolean;
  hasHabits: boolean;
  strength: number;
  level: LevelName;
  trend: Trend;
};

function stateOf(w: World, r: ResRow): ResolutionState & { habits: PHabit[] } {
  const habits = w.habits.filter((h) => h.resolution_id === r.id);
  const lastSunday = addDays(weekStart(w.today), -1);
  const [now, e1, e2, e3] = habits.length
    ? resolutionStrengthsAt(habits, w.lines, w.today, [w.today, lastSunday, addDays(lastSunday, -7), addDays(lastSunday, -14)])
    : [0, 0, 0, 0];
  return {
    id: r.id,
    name: r.name,
    paused: r.status === 'paused',
    hasHabits: habits.length > 0,
    strength: now,
    level: levelName(now),
    trend: strengthTrend(e3, e2, e1),
    habits,
  };
}

function ticks(w: World, habits: PHabit[], from: string, to: string): number {
  const ids = new Set(habits.map((h) => h.id));
  return w.lines.filter((l) => ids.has(l.habit_id) && l.done && l.date >= from && l.date <= to && l.date <= w.today).length;
}

/** Every week from the first week of the habits up to this week, oldest first. */
function historySquares(w: World, habits: PHabit[]): WeekSquare[] {
  if (!habits.length) return [];
  const start = habits.reduce((a, h) => (h.start < a ? h.start : a), habits[0].start);
  const out: WeekSquare[] = [];
  const thisMonday = weekStart(w.today);
  for (let m = weekStart(start); m <= thisMonday; m = addDays(m, 7)) out.push(weekSquare(habits, w.lines, m, w.today));
  return out;
}

function storedMilestones(resolutionId: string): (Milestone & { id: string })[] {
  return getDb().getAllSync<Milestone & { id: string }>('SELECT id, kind, value FROM milestone WHERE resolution_id = ?', resolutionId);
}

function storedBest(resolutionId: string): number {
  return Math.max(0, ...storedMilestones(resolutionId).filter((m) => m.kind === 'best_run').map((m) => m.value));
}

// ---------- the tab ----------

export type Ring = { done: number; total: number; colour: Colour };
export type TreeWeek = { monday: string; future: boolean; colour: Colour };
export type ResolutionRowData = ResolutionState & { count: number };

export type Overview = {
  hasHabits: boolean;
  /** Week: the habit-lines ring. */
  habitRing: Ring | null;
  /** Month / Year: one ring per week. */
  tree: { weeks: TreeWeek[]; mode: 'month' | 'year'; radius: number } | null;
  tasksRing: Ring;
  resolutions: ResolutionRowData[];
};

/** Full radius of the tree rings in a 160 circle. */
export const TREE_R = 74;

export function overview(period: Period, today: string): Overview {
  const w = load(today);
  const { from, to } = periodRange(period, today);
  const hasHabits = w.habits.length > 0;

  // Tasks ring: every line on the card.
  const t = countTasks(taskRows(from, to), from, to, today);
  const tasksRing: Ring = {
    done: t.done,
    total: t.total + predictedHabitLines(w.habits, w.lines, from, to, today),
    colour: scoreColour(t.done, t.plannedSoFar),
  };

  let habitRing: Ring | null = null;
  let tree: Overview['tree'] = null;
  if (hasHabits && period === 'Week') {
    const wt = weekTotals(w.habits, w.lines, from, today);
    habitRing = { done: wt.done, total: wt.plannedFull, colour: wt.colour };
  } else if (hasHabits) {
    const [y, m] = today.split('-').map(Number);
    // Weeks before the app's first day are left out (nothing was planned yet).
    const mondays = (period === 'Month' ? mondaysOfMonth(y, m) : mondaysOfIsoYear(y).filter((d) => d <= today)).filter(
      (d) => addDays(d, 6) >= w.first,
    );
    const weeks = mondays.map((monday) =>
      monday > today ? { monday, future: true, colour: 'green' as Colour } : { monday, future: false, colour: weekTotals(w.habits, w.lines, monday, today).colour },
    );
    tree = {
      weeks,
      mode: period === 'Month' ? 'month' : 'year',
      radius: period === 'Month' ? TREE_R : yearRadius(isoWeekNumber(today), TREE_R),
    };
  }

  const countTo = to < today ? to : today;
  const rows = w.resolutions.map((r) => {
    const s = stateOf(w, r);
    const { habits, ...rest } = s;
    return { ...rest, count: ticks(w, habits, from, countTo) };
  });
  // Paused resolutions last.
  const resolutions = [...rows.filter((r) => !r.paused), ...rows.filter((r) => r.paused)];
  return { hasHabits, habitRing, tree, tasksRing, resolutions };
}

// ---------- the resolution screen ----------

export type ResolutionDetail = ResolutionState & {
  words: string;
  line: string;
  secondNatureWeeks: number | null;
  year: number;
  /** One row per quarter; null = left out. */
  quarters: { label: string; squares: { monday: string; square: WeekSquare }[] }[];
  doneInYear: number;
  currentRun: number;
  bestRun: number;
};

export function resolutionDetail(id: string, today: string): ResolutionDetail | null {
  const w = load(today);
  const r = w.resolutions.find((x) => x.id === id);
  if (!r) return null;
  const s = stateOf(w, r);
  const [ago] = s.habits.length ? resolutionStrengthsAt(s.habits, w.lines, today, [addDays(today, -28)]) : [0];
  const weeks = s.trend.downWeeks > 0 ? null : secondNatureWeeks(s.strength, ago);
  const year = Number(today.slice(0, 4));
  const quarters = QUARTER_LABELS.map((label) => ({ label, squares: [] as { monday: string; square: WeekSquare }[] }));
  for (const monday of mondaysOfIsoYear(year)) {
    quarters[quarterOf(monday)].squares.push({ monday, square: weekSquare(s.habits, w.lines, monday, today) });
  }
  const run = runs(historySquares(w, s.habits), storedBest(id));
  const { habits, ...state } = s;
  return {
    ...state,
    words: s.paused ? 'Paused' : trendWords(s.level, s.trend),
    line: `Strength ${Math.round(s.strength)}.${weeks != null ? ` Second nature in about ${weeks} ${weeks === 1 ? 'week' : 'weeks'}.` : ''}`,
    secondNatureWeeks: weeks,
    year,
    quarters,
    doneInYear: ticks(w, habits, `${year}-01-01`, `${year}-12-31`),
    currentRun: run.current,
    bestRun: run.best,
  };
}

// ---------- Moment bar ----------

export type ResolutionStats = { resolutionId: string; name: string; strength: number; yearCount: number };

/** The resolution of a habit, with its strength and this year's ticks (before / after a tick). */
export function statsForHabit(habitId: string, today: string): ResolutionStats | null {
  const w = load(today);
  const h = w.habits.find((x) => x.id === habitId);
  if (!h) return null;
  const r = w.resolutions.find((x) => x.id === h.resolution_id);
  if (!r) return null;
  const habits = w.habits.filter((x) => x.resolution_id === r.id);
  const [strength] = resolutionStrengthsAt(habits, w.lines, today, [today]);
  const year = today.slice(0, 4);
  return { resolutionId: r.id, name: r.name, strength, yearCount: ticks(w, habits, `${year}-01-01`, `${year}-12-31`) };
}

// ---------- milestones ----------

function insertMilestone(resolutionId: string, m: Milestone, seen: boolean) {
  const ts = nowIso();
  getDb().runSync(
    'INSERT INTO milestone (id, created_at, updated_at, resolution_id, kind, value, reached_at, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    newId(), ts, ts, resolutionId, m.kind, m.value, ts, seen ? ts : null,
  );
}

/**
 * Look for new milestones (after a tick and when Today opens). The first time a resolution is
 * checked, what it has already reached is written as seen, so only new ones ever show.
 */
export function checkMilestones(today: string): number {
  const w = load(today);
  let added = 0;
  for (const r of w.resolutions) {
    if (r.status !== 'active') continue;
    const s = stateOf(w, r);
    if (!s.habits.length) continue;
    const squares = historySquares(w, s.habits);
    const run = runs(squares);
    const achieved = {
      level: levelIndex(s.strength),
      currentRun: run.current,
      bestBefore: run.bestBefore,
      anyGreenWeek: squares.includes('green'),
    };
    const key = `milestone_base_${r.id}`;
    if (!getMeta(key)) {
      if (achieved.level >= 1) insertMilestone(r.id, { kind: 'level', value: achieved.level }, true);
      if (achieved.anyGreenWeek) insertMilestone(r.id, { kind: 'first_full_week', value: 1 }, true);
      if (run.best >= 2) insertMilestone(r.id, { kind: 'best_run', value: run.best }, true);
      setMeta(key, today);
      continue;
    }
    for (const m of newMilestones(achieved, storedMilestones(r.id))) {
      insertMilestone(r.id, m, false);
      added += 1;
    }
  }
  return added;
}

export type MilestoneCard = {
  id: string;
  kind: MilestoneKind;
  value: number;
  resolutionId: string;
  name: string;
  /** "49 days in 2027. Strength 84." */
  sub: string;
};

/** The oldest milestone not seen yet (one card at a time). */
export function nextMilestone(today: string): MilestoneCard | null {
  const row = getDb().getFirstSync<{ id: string; kind: MilestoneKind; value: number; resolution_id: string; name: string; status: string }>(
    `SELECT m.id, m.kind, m.value, m.resolution_id, r.name, r.status FROM milestone m JOIN resolution r ON r.id = m.resolution_id
     WHERE m.seen_at IS NULL AND r.status = 'active' ORDER BY m.reached_at, m.created_at LIMIT 1`,
  );
  if (!row) return null;
  const w = load(today);
  const habits = w.habits.filter((h) => h.resolution_id === row.resolution_id);
  const [strength] = habits.length ? resolutionStrengthsAt(habits, w.lines, today, [today]) : [0];
  const year = today.slice(0, 4);
  const n = ticks(w, habits, `${year}-01-01`, `${year}-12-31`);
  const unit = habits.every((h) => h.rhythm_type === 'daily') ? (n === 1 ? 'day' : 'days') : n === 1 ? 'time' : 'times';
  return {
    id: row.id,
    kind: row.kind,
    value: row.value,
    resolutionId: row.resolution_id,
    name: row.name,
    sub: `${n} ${unit} in ${year}. Strength ${Math.round(strength)}.`,
  };
}

export function markMilestoneSeen(id: string) {
  const ts = nowIso();
  getDb().runSync('UPDATE milestone SET seen_at = ?, updated_at = ? WHERE id = ?', ts, ts, id);
}

// ---------- the switch remembers its place ----------

export function getPeriod(): Period {
  const v = getMeta('progress_period');
  return v === 'Month' || v === 'Year' ? v : 'Week';
}

export function savePeriod(p: Period) {
  setMeta('progress_period', p);
}
