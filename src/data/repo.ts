// Small repository layer: every read and write the screens need, on top of SQLite.
// The rules themselves live in src/lib (pure, tested); this file only applies them.
import { addDays, dayAndMonth, daysFromUntil, weekStart } from '@/lib/dates';
import { habitsForDay } from '@/lib/habits';
import { checkHighlight, defaultDayOrder, planMidnight, type HighlightCheck } from '@/lib/rules';
import type { Habit, HabitChoice, RepeatRuleShape, Task } from '@/lib/types';
import { getDb, newId, nowIso } from './db';

// ---------- row mapping ----------

type TaskRow = Omit<Task, 'is_highlight' | 'done' | 'skipped'> & {
  is_highlight: number;
  done: number;
  skipped: number;
};
type HabitRow = Omit<Habit, 'weekdays' | 'choices' | 'needs_choice'> & {
  weekdays: string;
  choices: string;
  needs_choice: number;
};

function toTask(r: TaskRow): Task {
  return { ...r, is_highlight: !!r.is_highlight, done: !!r.done, skipped: !!r.skipped };
}

function toHabit(r: HabitRow): Habit {
  return {
    ...r,
    weekdays: JSON.parse(r.weekdays || '[]'),
    choices: JSON.parse(r.choices || '[]'),
    needs_choice: !!r.needs_choice,
  };
}

// ---------- app settings (app_meta) ----------

export function getMeta(key: string): string | null {
  const r = getDb().getFirstSync<{ value: string | null }>('SELECT value FROM app_meta WHERE key = ?', key);
  return r?.value ?? null;
}

export function setMeta(key: string, value: string) {
  getDb().runSync(
    'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

export const onboarding = {
  seen: () => getMeta('onboarding_seen') === '1',
  markSeen: () => setMeta('onboarding_seen', '1'),
};

/** The first day the app was used; no habit lines are created before it. */
export function firstDay(today: string): string {
  const v = getMeta('first_day');
  if (v) return v;
  setMeta('first_day', today);
  return today;
}

// ---------- resolutions and habits ----------

export function countResolutions(): number {
  return getDb().getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM resolution')?.n ?? 0;
}

/** Active habits of active resolutions, in their set order. */
export function activeHabits(): Habit[] {
  return getDb()
    .getAllSync<HabitRow>(
      `SELECT h.* FROM habit h JOIN resolution r ON r.id = h.resolution_id
       WHERE h.status = 'active' AND r.status = 'active' ORDER BY h.position`,
    )
    .map(toHabit);
}

function doneElsewhereThisWeek(habitId: string, date: string): number {
  const start = weekStart(date);
  const end = addDays(start, 6);
  return (
    getDb().getFirstSync<{ n: number }>(
      `SELECT COUNT(*) AS n FROM task WHERE habit_id = ? AND done = 1 AND deleted_at IS NULL
       AND date >= ? AND date <= ? AND date <> ?`,
      habitId,
      start,
      end,
      date,
    )?.n ?? 0
  );
}

// ---------- days ----------

export type DayLine = Task & {
  /** Habit that needs a choice and has none yet: the line shows "Choose". */
  needsChoice: boolean;
  habitChoices: HabitChoice[];
  habitText: string | null;
};

type DayLineRow = TaskRow & { h_needs_choice: number | null; h_choices: string | null; h_text: string | null };

/** The lines on a day's card, in their order (habit lines taken off with "Not today" are hidden). */
export function dayLines(date: string): DayLine[] {
  return getDb()
    .getAllSync<DayLineRow>(
      `SELECT t.*, h.needs_choice AS h_needs_choice, h.choices AS h_choices, h.card_text AS h_text
       FROM task t LEFT JOIN habit h ON h.id = t.habit_id
       WHERE t.list = 'day' AND t.date = ? AND t.deleted_at IS NULL AND t.skipped = 0
       ORDER BY t.position, t.created_at`,
      date,
    )
    .map((r) => {
      const { h_needs_choice, h_choices, h_text, ...rest } = r;
      const task = toTask(rest);
      return {
        ...task,
        needsChoice: !!h_needs_choice && !task.choice_text,
        habitChoices: JSON.parse(h_choices || '[]'),
        habitText: h_text,
      };
    });
}

function allDayTasks(date: string): Task[] {
  return getDb()
    .getAllSync<TaskRow>(
      `SELECT * FROM task WHERE list = 'day' AND date = ? AND deleted_at IS NULL ORDER BY position, created_at`,
      date,
    )
    .map(toTask);
}

function insertTask(fields: Partial<Task> & { text: string }): string {
  const id = newId();
  const now = nowIso();
  getDb().runSync(
    `INSERT INTO task (id, created_at, updated_at, text, list, date, position, is_highlight, done,
      came_from_date, habit_id, choice_text, skipped, repeat_rule_id, occurrence_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?)`,
    id,
    now,
    now,
    fields.text,
    fields.list ?? 'day',
    fields.date ?? null,
    fields.position ?? 0,
    fields.is_highlight ? 1 : 0,
    fields.came_from_date ?? null,
    fields.habit_id ?? null,
    fields.choice_text ?? null,
    fields.repeat_rule_id ?? null,
    fields.occurrence_date ?? null,
  );
  return id;
}

function writePositions(ids: string[]) {
  const d = getDb();
  const now = nowIso();
  ids.forEach((id, i) => d.runSync('UPDATE task SET position = ?, updated_at = ? WHERE id = ?', i, now, id));
}

/**
 * Make sure a day has its habit lines. The first time a day is opened (or reached at
 * midnight) its due habits are added and the day gets the default order: habits in their
 * set order, then repeating tasks, then other tasks. Today and later days are kept up to
 * date for "times a week" habits (the line leaves once the week's count is reached).
 */
export function ensureDay(date: string, today: string) {
  if (date < firstDay(today)) return;
  const d = getDb();
  const opened = !!d.getFirstSync('SELECT date FROM opened_day WHERE date = ?', date);
  if (opened && date < today) return;

  d.withTransactionSync(() => {
    const habits = activeHabits();
    // Every habit row on this day, including skipped or deleted ones: never recreate those.
    const existing = d.getAllSync<{ id: string; habit_id: string; done: number; skipped: number;
      choice_text: string | null; is_highlight: number; deleted_at: string | null }>(
      `SELECT id, habit_id, done, skipped, choice_text, is_highlight, deleted_at FROM task
       WHERE list = 'day' AND date = ? AND habit_id IS NOT NULL`,
      date,
    );
    const byHabit = new Map(existing.map((e) => [e.habit_id, e]));
    const due = habitsForDay(habits, date, (id) => doneElsewhereThisWeek(id, date));
    const dueIds = new Set(due.map((h) => h.id));

    const added: string[] = [];
    for (const h of due) {
      if (byHabit.has(h.id)) continue;
      added.push(insertTask({ text: h.card_text, date, habit_id: h.id, position: 10_000 + h.position }));
    }

    if (opened) {
      // Times-a-week lines that are no longer due and were never touched leave the card.
      for (const h of habits) {
        const row = byHabit.get(h.id);
        if (h.rhythm_type !== 'times_per_week' || !row || dueIds.has(h.id)) continue;
        if (row.done || row.skipped || row.choice_text || row.is_highlight || row.deleted_at) continue;
        d.runSync('DELETE FROM task WHERE id = ?', row.id);
      }
      if (added.length) {
        // New habits (added since the day was opened) go after the existing habit lines.
        const lines = allDayTasks(date);
        const kept = lines.filter((t) => !added.includes(t.id));
        const lastHabit = kept.reduce((acc, t, i) => (t.habit_id ? i : acc), -1);
        const ordered = [...kept];
        ordered.splice(lastHabit + 1, 0, ...lines.filter((t) => added.includes(t.id)));
        writePositions(ordered.map((t) => t.id));
      }
    } else {
      const habitPos = new Map(habits.map((h) => [h.id, h.position]));
      const lines = allDayTasks(date).map((t) => ({
        ...t,
        habitPosition: t.habit_id ? habitPos.get(t.habit_id) ?? 0 : undefined,
      }));
      writePositions(defaultDayOrder(lines).map((t) => t.id));
      d.runSync('INSERT OR IGNORE INTO opened_day (date, opened_at) VALUES (?, ?)', date, nowIso());
    }
  });
}

/**
 * The midnight rule, run when the app opens or comes back to the foreground:
 * for every passed day, habit lines are created (open ones stay as missed), and
 * unfinished ordinary tasks move to Next with the day they came from.
 */
export function runMidnight(today: string) {
  const d = getDb();
  const start = firstDay(today);
  const last = getMeta('last_midnight_day');
  if (last === today) return;
  // Days that passed without the app being opened still get their habit lines (as missed).
  let from = last && last > start ? last : start;
  if (from < addDays(today, -400)) from = addDays(today, -400);
  for (const day of daysFromUntil(from, today)) ensureDay(day, today);

  const open = d
    .getAllSync<TaskRow>(
      `SELECT * FROM task WHERE list = 'day' AND date < ? AND done = 0 AND deleted_at IS NULL`,
      today,
    )
    .map(toTask);
  const rules = new Map(
    d
      .getAllSync<{ id: string; interval: number; unit: RepeatRuleShape['unit']; weekdays: string }>(
        'SELECT id, interval, unit, weekdays FROM repeat_rule',
      )
      .map((r) => [r.id, { interval: r.interval, unit: r.unit, weekdays: JSON.parse(r.weekdays || '[]') }]),
  );
  const plan = planMidnight(open, today, (id) => rules.get(id));
  const now = nowIso();
  d.withTransactionSync(() => {
    for (const m of plan.toNext) {
      d.runSync(
        `UPDATE task SET list = 'next', date = NULL, came_from_date = ?, is_highlight = 0, updated_at = ? WHERE id = ?`,
        m.came_from_date,
        now,
        m.id,
      );
    }
    for (const id of plan.drop) d.runSync('UPDATE task SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
  });
  setMeta('last_midnight_day', today);
}

// ---------- task actions ----------

/** Add a task on the first free line of the day. */
export function addTask(date: string, text: string): string {
  const max = getDb().getFirstSync<{ m: number | null }>(
    `SELECT MAX(position) AS m FROM task WHERE list = 'day' AND date = ? AND deleted_at IS NULL`,
    date,
  )?.m;
  return insertTask({ text: text.trim(), date, position: (max ?? -1) + 1 });
}

export function setDone(id: string, done: boolean) {
  const now = nowIso();
  getDb().runSync(
    'UPDATE task SET done = ?, done_at = ?, updated_at = ? WHERE id = ?',
    done ? 1 : 0,
    done ? now : null,
    now,
    id,
  );
}

/** Soft delete (kept for Undo). */
export function deleteTask(id: string) {
  const now = nowIso();
  getDb().runSync('UPDATE task SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
}

export function restoreTask(id: string) {
  getDb().runSync('UPDATE task SET deleted_at = NULL, updated_at = ? WHERE id = ?', nowIso(), id);
}

/** Habit "Not today": takes the line off today's card only. */
export function skipHabitLine(id: string, skipped = true) {
  getDb().runSync('UPDATE task SET skipped = ?, updated_at = ? WHERE id = ?', skipped ? 1 : 0, nowIso(), id);
}

/** The choice for a habit that needs one ("Padel 18:00"); null clears it. */
export function setChoice(id: string, choiceText: string | null) {
  getDb().runSync('UPDATE task SET choice_text = ?, updated_at = ? WHERE id = ?', choiceText, nowIso(), id);
}

/** Save the order of a day's visible lines. */
export function reorderDay(orderedIds: string[]) {
  getDb().withTransactionSync(() => writePositions(orderedIds));
}

/** Today's highlight (the switch itself comes with the task sheet in Phase 3). */
export function setHighlight(id: string, on: boolean): HighlightCheck {
  const t = getDb().getFirstSync<TaskRow>('SELECT * FROM task WHERE id = ?', id);
  if (!t || !t.date) return { ok: true };
  if (on) {
    const check = checkHighlight(allDayTasks(t.date), id, t.date);
    if (!check.ok) return check;
  }
  getDb().runSync('UPDATE task SET is_highlight = ?, updated_at = ? WHERE id = ?', on ? 1 : 0, nowIso(), id);
  return { ok: true };
}

// ---------- birthdays ----------

export function birthdaysOn(date: string): string[] {
  const { day, month } = dayAndMonth(date);
  return getDb()
    .getAllSync<{ name: string }>('SELECT name FROM birthday WHERE day = ? AND month = ? ORDER BY name', day, month)
    .map((r) => r.name);
}
