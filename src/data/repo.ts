// Small repository layer: every read and write the screens need, on top of SQLite.
// The rules themselves live in src/lib (pure, tested); this file only applies them.
import { addDays, dayAndMonth, daysFromUntil, weekStart } from '@/lib/dates';
import { habitRhythmText, habitsForDay } from '@/lib/habits';
import { bringForwardPlan, makeNextOrder, moveInOrder } from '@/lib/burners';
import { BURNER_MOVE_SQL } from './schema';
import {
  describeRule,
  newRule,
  planDayCopies,
  planRename,
  planRuleChange,
  ruleFromRow,
  shortRhythm,
  stopAfter,
  stopRepeating,
  type CopyRow,
  type RepeatPattern,
  type RepeatRule,
  type RepeatRuleRow,
} from '@/lib/repeat';
import { checkHighlight, planMidnight, type HighlightCheck } from '@/lib/rules';
import { planMove, type MoveTarget } from '@/lib/tasks';
import { ageOn, birthdaysToShow, type BirthdayDismissal } from '@/lib/reminders';
import { linesToRemove } from '@/lib/resolutions';
import { mergeOrder, placeNew, recurringKey, recurringOrder, reseat, type RecurringTemplate } from '@/lib/recurring';
import type { Habit, HabitChoice, Task } from '@/lib/types';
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

type RuleRow = RepeatRuleRow;
const toRule = ruleFromRow;

// ---------- repeat rules ----------

/** Every repeat rule (ended ones too: their old copies still show their rhythm). */
export function allRules(): (RepeatRule & { id: string })[] {
  return getDb().getAllSync<RuleRow>('SELECT * FROM repeat_rule ORDER BY created_at').map(toRule);
}

export function rulesById(): Map<string, RepeatRule & { id: string }> {
  return new Map(allRules().map((r) => [r.id, r]));
}

export function getRule(id: string): (RepeatRule & { id: string }) | null {
  const r = getDb().getFirstSync<RuleRow>('SELECT * FROM repeat_rule WHERE id = ?', id);
  return r ? toRule(r) : null;
}

/** Short rhythm per rule id, for card lines and list rows ("every month, 1st"). */
export function ruleRhythms(): Map<string, string> {
  return new Map(allRules().map((r) => [r.id, shortRhythm(r)]));
}

const RULE_FIELDS = [
  'text', 'start_date', 'interval', 'unit', 'weekdays', 'month_mode', 'day_of_month', 'nth', 'weekday',
  'month', 'ends_type', 'end_date', 'count', 'ended_on',
] as const;

function ruleValues(r: RepeatRule) {
  return RULE_FIELDS.map((f) => (f === 'weekdays' ? JSON.stringify(r.weekdays ?? []) : (r[f] ?? null)));
}

function insertRule(r: RepeatRule): string {
  const id = newId();
  const now = nowIso();
  getDb().runSync(
    `INSERT INTO repeat_rule (id, created_at, updated_at, ${RULE_FIELDS.join(', ')})
     VALUES (?, ?, ?, ${RULE_FIELDS.map(() => '?').join(', ')})`,
    id, now, now, ...ruleValues(r),
  );
  return id;
}

function updateRule(id: string, r: RepeatRule) {
  getDb().runSync(
    `UPDATE repeat_rule SET ${RULE_FIELDS.map((f) => `${f} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...ruleValues(r), nowIso(), id,
  );
}

function endRule(id: string, endedOn: string) {
  getDb().runSync('UPDATE repeat_rule SET ended_on = ?, updated_at = ? WHERE id = ?', endedOn, nowIso(), id);
}

/**
 * Copies of a rule already made for days after `day` (by opening those days ahead) that were
 * not touched: removed when the rule changes or stops, so the days get what the rule now says.
 */
function removeLaterCopies(ruleId: string, day: string) {
  getDb().runSync(
    `DELETE FROM task WHERE repeat_rule_id = ? AND list = 'day' AND date > ? AND done = 0 AND is_highlight = 0`,
    ruleId, day,
  );
}

/** The day a change to a repeating task counts from: the day it is on, or today for Later. */
function changeDay(t: Task, today: string): string {
  return t.list === 'day' && t.date ? t.date : today;
}

/** The task's rule, its sentence ("Every month on the 1st") and short rhythm, or null. */
export function repeatInfo(taskId: string): { rule: RepeatRule; sentence: string; short: string } | null {
  const t = getTask(taskId);
  if (!t?.repeat_rule_id) return null;
  const rule = getRule(t.repeat_rule_id);
  if (!rule) return null;
  return { rule, sentence: describeRule(rule), short: shortRhythm(rule) };
}

/**
 * "Done" in the Repeat sheet. A new rule starts on the task's day; a changed rule applies
 * from that day on (the old rule ends the day before); "Does not repeat" ends the rule and
 * keeps this task as an ordinary task. Earlier days keep what they had.
 */
export function setTaskRepeat(taskId: string, pattern: RepeatPattern | null, today: string) {
  const t = getTask(taskId);
  if (!t || t.habit_id) return;
  const d = getDb();
  const day = changeDay(t, today);
  const occurrence = t.list === 'day' ? day : null;
  const old = t.repeat_rule_id ? getRule(t.repeat_rule_id) : null;
  const link = (ruleId: string | null, occ: string | null) =>
    d.runSync('UPDATE task SET repeat_rule_id = ?, occurrence_date = ?, updated_at = ? WHERE id = ?', ruleId, occ, nowIso(), taskId);

  d.withTransactionSync(() => {
    if (!old) {
      if (!pattern) return;
      link(insertRule(newRule(pattern, t.text, day)), occurrence);
      return;
    }
    if (!pattern) {
      endRule(old.id!, stopRepeating(old, day).ended_on);
      removeLaterCopies(old.id!, day);
      link(null, null);
      return;
    }
    const plan = planRuleChange(old, day, pattern, t.text);
    if (plan.kind === 'none') return;
    if (plan.kind === 'update') {
      updateRule(old.id!, plan.rule);
      removeLaterCopies(old.id!, day);
      link(old.id!, occurrence);
    } else if (plan.kind === 'split') {
      endRule(old.id!, plan.ended_on);
      removeLaterCopies(old.id!, day);
      const created = insertRule(plan.rule);
      inheritCardOrder(created, old.id!);
      link(created, occurrence);
    }
  });
}

/**
 * "Stop repeating" in the Delete question: the rule's last day is this copy's day (today for
 * Later), so that day and the past keep their copies and later ones go. The copy the owner
 * chose to delete goes too (the question started from Delete).
 */
export function stopRepeatingTask(taskId: string, today: string) {
  const t = getTask(taskId);
  if (!t?.repeat_rule_id) return;
  const rule = getRule(t.repeat_rule_id);
  const day = changeDay(t, today);
  const d = getDb();
  d.withTransactionSync(() => {
    if (rule) endRule(rule.id!, stopAfter(day).ended_on);
    removeLaterCopies(t.repeat_rule_id!, day);
    d.runSync('UPDATE task SET deleted_at = ?, updated_at = ? WHERE id = ?', nowIso(), nowIso(), taskId);
  });
}

function addException(ruleId: string, occurrence: string, kind: 'deleted' | 'moved'): string {
  const id = newId();
  const now = nowIso();
  getDb().runSync(
    'INSERT INTO repeat_exception (id, created_at, updated_at, repeat_rule_id, occurrence_date, kind) VALUES (?, ?, ?, ?, ?, ?)',
    id, now, now, ruleId, occurrence, kind,
  );
  return id;
}

/**
 * "Only today's": deletes this copy only (the rule carries on). An exception stops the copy
 * from being made again. Returns what Undo needs.
 */
export function deleteOnlyThisCopy(taskId: string): { before: Task; exceptionId: string | null } | null {
  const before = getTask(taskId);
  if (!before) return null;
  const occ = before.occurrence_date ?? before.date;
  const exceptionId = before.repeat_rule_id && occ ? addException(before.repeat_rule_id, occ, 'deleted') : null;
  deleteTask(taskId);
  return { before, exceptionId };
}

export function undoDeleteOnlyThisCopy(r: { before: Task; exceptionId: string | null }) {
  restoreTaskSnapshot(r.before);
  if (r.exceptionId) getDb().runSync('DELETE FROM repeat_exception WHERE id = ?', r.exceptionId);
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
      came_from_date, habit_id, choice_text, skipped, repeat_rule_id, occurrence_date, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?)`,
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
    fields.source === 'claude' ? 'claude' : 'owner',
  );
  return id;
}

function writePositions(ids: string[]) {
  const d = getDb();
  const now = nowIso();
  ids.forEach((id, i) => d.runSync('UPDATE task SET position = ?, updated_at = ? WHERE id = ?', i, now, id));
}

/**
 * Gives lines that are new on a day their place; the rest keeps the owner's order, also when it was
 * set on another device before this one opened the day. The change time stays as it is: this is
 * not the owner's change, and a device with old copies must not make them look new (they would
 * win over a tick or a move made on another device).
 */
function arrangeDay(date: string, added: string[]) {
  const d = getDb();
  placeNew(allDayTasks(date), recurringCardOrder(), added).forEach((t, i) => {
    if (t.position !== i) d.runSync('UPDATE task SET position = ? WHERE id = ?', i, t.id);
  });
}

/**
 * After a sync: when two devices started the same day before seeing each other, both made that
 * day's habit lines and repeating tasks. Keep one of each. Every device picks the same one from
 * the same rows: done first, then one with a choice made, then the last changed.
 * When the one that stays was never touched but another was, it takes that one's place on the
 * card: the owner may have dragged lines on the other device.
 * Returns how many extra lines were removed.
 */
export function removeDoubleLines(): number {
  const d = getDb();
  const rows = d.getAllSync<{
    id: string; kind: 'habit' | 'repeat'; what: string; day: string; position: number; created_at: string; updated_at: string;
  }>(
    `SELECT id, kind, what, day, position, created_at, updated_at FROM (
       SELECT id, 'habit' AS kind, habit_id AS what, date AS day, done, is_highlight, choice_text, skipped, position, created_at, updated_at
         FROM task WHERE habit_id IS NOT NULL AND list = 'day' AND date IS NOT NULL AND deleted_at IS NULL
       UNION ALL
       SELECT id, 'repeat', repeat_rule_id, occurrence_date, done, is_highlight, choice_text, skipped, position, created_at, updated_at
         FROM task WHERE repeat_rule_id IS NOT NULL AND occurrence_date IS NOT NULL AND deleted_at IS NULL
     ) ORDER BY done DESC, is_highlight DESC, choice_text IS NOT NULL DESC, skipped DESC, updated_at DESC, id`,
  );
  const kept = new Map<string, (typeof rows)[number]>();
  const place = new Map<string, number>();
  const touched = (r: (typeof rows)[number]) => r.updated_at > r.created_at;
  const extra = rows.filter((r) => {
    const key = `${r.kind}|${r.what}|${r.day}`;
    const keep = kept.get(key);
    if (!keep) {
      kept.set(key, r);
      return false;
    }
    if (!touched(keep) && touched(r) && !place.has(keep.id) && r.position !== keep.position) place.set(keep.id, r.position);
    return true;
  });
  if (!extra.length) return 0;
  const now = nowIso();
  d.withTransactionSync(() => {
    for (const [id, position] of place) d.runSync('UPDATE task SET position = ?, updated_at = ? WHERE id = ?', position, now, id);
    for (const r of extra) {
      if (r.kind === 'habit') d.runSync('DELETE FROM task WHERE id = ?', r.id);
      else d.runSync('UPDATE task SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, r.id);
    }
  });
  return extra.length;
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

    // Repeating tasks that fall on this day get their copy (only now: never ahead). A copy still
    // open from an earlier time comes to this day instead of a second line (planDayCopies).
    const plan = planDayCopies(
      allRules(),
      date,
      today,
      d
        .getAllSync<Omit<CopyRow, 'done'> & { done: number }>(
          `SELECT id, repeat_rule_id, list, date, occurrence_date, done, deleted_at FROM task
           WHERE repeat_rule_id IS NOT NULL AND (occurrence_date = ? OR (done = 0 AND deleted_at IS NULL))`,
          date,
        )
        .map((c) => ({ ...c, done: !!c.done })),
      d.getAllSync<{ repeat_rule_id: string; occurrence_date: string }>(
        'SELECT repeat_rule_id, occurrence_date FROM repeat_exception WHERE occurrence_date = ?',
        date,
      ),
    );
    for (const c of plan.create) {
      added.push(
        insertTask({ text: c.text, date, repeat_rule_id: c.repeat_rule_id, occurrence_date: c.occurrence_date, position: 20_000, source: c.source }),
      );
    }
    const now = nowIso();
    for (const m of plan.move) {
      if (m.from_occurrence && m.from_occurrence !== date) {
        const has = d.getFirstSync('SELECT id FROM repeat_exception WHERE repeat_rule_id = ? AND occurrence_date = ?', m.repeat_rule_id, m.from_occurrence);
        if (!has) addException(m.repeat_rule_id, m.from_occurrence, 'moved');
      }
      d.runSync(
        `UPDATE task SET position = CASE WHEN list = 'day' AND date = ? THEN position ELSE 20000 END,
         list = 'day', date = ?, occurrence_date = ?, came_from_date = NULL, is_highlight = 0, updated_at = ? WHERE id = ?`,
        date, date, date, now, m.id,
      );
      added.push(m.id);
    }
    for (const id of plan.remove) d.runSync('UPDATE task SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);

    if (opened) {
      // Habit lines that are no longer due (week's count reached, habit paused or set aside,
      // rhythm changed) and were never touched leave the card.
      // A line whose habit is not on this phone (yet: it may still be coming in with the sync)
      // is left alone.
      const known = new Set(d.getAllSync<{ id: string }>('SELECT id FROM habit').map((h) => h.id));
      const stale = linesToRemove(
        existing
          .filter((e) => known.has(e.habit_id))
          .map((e) => ({ ...e, done: !!e.done, skipped: !!e.skipped, is_highlight: !!e.is_highlight })),
        dueIds,
      );
      for (const id of stale) d.runSync('DELETE FROM task WHERE id = ?', id);
      // New habit lines and repeat copies take their place in the recurring order.
      if (added.length) arrangeDay(date, added);
    } else {
      // First time: recurring lines on top in their remembered order, then the other tasks.
      arrangeDay(date, added);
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
  const start = firstDay(today);
  const last = getMeta('last_midnight_day');
  if (last === today) return;
  // Days that passed without the app being opened still get their habit lines (as missed).
  let from = last && last > start ? last : start;
  if (from < addDays(today, -400)) from = addDays(today, -400);
  for (const day of daysFromUntil(from, today)) ensureDay(day, today);

  carryOver(today);
  setMeta('last_midnight_day', today);
}

/**
 * Second half of the midnight rule: unfinished ordinary tasks on passed days go to Next
 * (copies of daily repeats are dropped). Also run after a sync brings in a task for a passed day.
 */
export function carryOver(today: string) {
  const d = getDb();
  const open = d
    .getAllSync<TaskRow>(
      `SELECT * FROM task WHERE list = 'day' AND date < ? AND done = 0 AND deleted_at IS NULL`,
      today,
    )
    .map(toTask);
  if (!open.length) return;
  const rules = rulesById();
  const plan = planMidnight(open, today, (id) => rules.get(id));
  const now = nowIso();
  d.withTransactionSync(() => {
    // Arrivals go to the end of Next, oldest day first.
    let pos = endPosition('next', null);
    const arrivals = [...plan.toNext].sort((a, b) => a.came_from_date.localeCompare(b.came_from_date));
    for (const m of arrivals) {
      d.runSync(
        `UPDATE task SET list = 'next', date = NULL, came_from_date = ?, is_highlight = 0, position = ?, updated_at = ? WHERE id = ?`,
        m.came_from_date,
        pos++,
        now,
        m.id,
      );
    }
    for (const id of plan.drop) d.runSync('UPDATE task SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
  });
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
  const d = getDb();
  d.runSync(
    'UPDATE task SET done = ?, done_at = ?, updated_at = ? WHERE id = ?',
    done ? 1 : 0,
    done ? now : null,
    now,
    id,
  );
  // A project step put on a day is done when its task is done (and the other way round).
  const t = d.getFirstSync<{ project_step_id: string | null }>('SELECT project_step_id FROM task WHERE id = ?', id);
  if (t?.project_step_id) {
    d.runSync('UPDATE project_step SET done = ?, updated_at = ? WHERE id = ?', done ? 1 : 0, now, t.project_step_id);
  }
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

/** Days between `from` and `until` (inclusive) that have tasks: the dots in "Move to a date". */
export function daysWithTasks(from: string, until: string): Set<string> {
  const rows = getDb().getAllSync<{ date: string }>(
    `SELECT DISTINCT date FROM task WHERE list = 'day' AND deleted_at IS NULL AND skipped = 0 AND date BETWEEN ? AND ?`,
    from,
    until,
  );
  return new Set(rows.map((r) => r.date));
}

// ---------- the order of recurring lines (feedback round 1, item 4) ----------

/** Every habit and repeat rule, in the remembered card order. */
export function recurringCardOrder(): string[] {
  const d = getDb();
  const habits = d.getAllSync<{ id: string; card_order: number | null; position: number; created_at: string }>(
    'SELECT id, card_order, position, created_at FROM habit',
  );
  const rules = d.getAllSync<{ id: string; card_order: number | null; created_at: string }>(
    'SELECT id, card_order, created_at FROM repeat_rule',
  );
  const t: RecurringTemplate[] = [
    ...habits.map((h) => ({ key: `h:${h.id}`, cardOrder: h.card_order, kind: 'habit' as const, position: h.position, createdAt: h.created_at })),
    ...rules.map((r) => ({ key: `r:${r.id}`, cardOrder: r.card_order, kind: 'rule' as const, position: 0, createdAt: r.created_at })),
  ];
  return recurringOrder(t);
}

/**
 * A line was dragged on a day (`orderedIds` = the day's lines after the drag). Any line can go
 * anywhere; that place is for this day only. When the recurring lines changed order among
 * themselves, that order is remembered for every habit and repeat rule, and today and the later
 * days that were already made follow it.
 */
export function dragDay(date: string, today: string, orderedIds: string[]) {
  const d = getDb();
  const byId = new Map(allDayTasks(date).map((t) => [t.id, t]));
  const lines = orderedIds.map((id) => byId.get(id)).filter((t): t is Task => !!t);
  const dayKeys = lines.map(recurringKey).filter((k): k is string => !!k);
  const full = recurringCardOrder();
  const before = full.filter((k) => dayKeys.includes(k));
  const changed = before.join() !== dayKeys.join();
  d.withTransactionSync(() => {
    writePositions(lines.map((t) => t.id));
    if (!changed) return;
    const next = mergeOrder(full, dayKeys);
    const now = nowIso();
    next.forEach((k, i) => {
      const [kind, id] = [k.slice(0, 1), k.slice(2)];
      d.runSync(`UPDATE ${kind === 'h' ? 'habit' : 'repeat_rule'} SET card_order = ?, updated_at = ? WHERE id = ?`, i, now, id);
    });
    const days = d.getAllSync<{ date: string }>('SELECT date FROM opened_day WHERE date >= ? AND date != ?', today, date);
    for (const { date: other } of days) {
      const current = allDayTasks(other);
      const re = reseat(current, next);
      if (re.some((t, i) => t.id !== current[i].id)) writePositions(re.map((t) => t.id));
    }
  });
}

/** A rule that replaces another from a day on keeps the old one's place in the order. */
function inheritCardOrder(newRuleId: string, oldRuleId: string) {
  getDb().runSync('UPDATE repeat_rule SET card_order = (SELECT card_order FROM repeat_rule WHERE id = ?) WHERE id = ?', oldRuleId, newRuleId);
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

/**
 * Okido 11, "Swap": this task becomes its day's highlight and the other one loses the switch.
 */
export function swapHighlight(id: string) {
  const t = getDb().getFirstSync<TaskRow>('SELECT * FROM task WHERE id = ?', id);
  if (!t || !t.date || t.list !== 'day') return;
  const now = nowIso();
  getDb().withTransactionSync(() => {
    getDb().runSync(
      `UPDATE task SET is_highlight = 0, updated_at = ? WHERE list = 'day' AND date = ? AND is_highlight = 1 AND deleted_at IS NULL AND id != ?`,
      now,
      t.date,
      id,
    );
    getDb().runSync('UPDATE task SET is_highlight = 1, updated_at = ? WHERE id = ?', now, id);
  });
}

/**
 * A front-burner to-do becomes the day's highlight (owner, 23 Dec 2026): it goes on that day when
 * it is not there yet (never a second copy) and takes over from any other highlight.
 */
export function highlightStep(stepId: string, date: string, today: string) {
  const r = planStep(stepId, date, today);
  if (r) swapHighlight(r.taskId);
}

// ---------- birthdays ----------

/** age: what they turn in this day's year, null without a birth year. */
export type DayBirthday = { id: string; name: string; age: number | null };

/** Birthdays to show as boxes on this day (closed ones left out, see birthdaysToShow). */
export function birthdaysOn(date: string): DayBirthday[] {
  const { day, month } = dayAndMonth(date);
  const d = getDb();
  // 29 February also shows on 28 February in a year without it.
  const rows = d.getAllSync<{ id: string; name: string; day: number; month: number; birth_year: number | null }>(
    'SELECT id, name, day, month, birth_year FROM birthday WHERE (day = ? AND month = ?) OR (day = 29 AND month = 2)',
    day,
    month,
  );
  const dismissals = d.getAllSync<BirthdayDismissal>(
    'SELECT birthday_id, date FROM birthday_dismissal WHERE date = ?',
    date,
  );
  return birthdaysToShow(rows, dismissals, date).map((r) => ({ id: r.id, name: r.name, age: ageOn(r.birth_year, date) }));
}

/** "×" on a birthday box: taken care of, gone for this date only. */
export function dismissBirthday(birthdayId: string, date: string) {
  const now = nowIso();
  getDb().runSync(
    'INSERT OR IGNORE INTO birthday_dismissal (id, created_at, updated_at, birthday_id, date) VALUES (?, ?, ?, ?, ?)',
    newId(), now, now, birthdayId, date,
  );
}

// ---------- task sheet ----------

const TASK_COLUMNS = [
  'text', 'list', 'date', 'position', 'is_highlight', 'done', 'done_at', 'came_from_date', 'habit_id',
  'choice_text', 'skipped', 'repeat_rule_id', 'occurrence_date', 'project_step_id', 'deleted_at',
] as const;

export function getTask(id: string): Task | null {
  const r = getDb().getFirstSync<TaskRow>('SELECT * FROM task WHERE id = ?', id);
  return r ? toTask(r) : null;
}

/**
 * Write a task back exactly as it was (Undo). Every column is restored, so whatever the
 * action changed (list, day, position, highlight, done, deleted) is undone.
 */
export function restoreTaskSnapshot(t: Task) {
  const d = getDb();
  const values = TASK_COLUMNS.map((c) => {
    const v = t[c];
    return typeof v === 'boolean' ? (v ? 1 : 0) : (v ?? null);
  });
  d.runSync(
    `UPDATE task SET ${TASK_COLUMNS.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...values,
    nowIso(),
    t.id,
  );
  // Okido's phone-only columns go back too (after the list change, which resets someday_since).
  if (t.someday_since) {
    d.runSync(`UPDATE task SET someday_since = ? WHERE id = ? AND list = 'someday'`, t.someday_since, t.id);
  }
  if (t.tomorrow_moves !== undefined) {
    d.runSync('UPDATE task SET tomorrow_moves = ? WHERE id = ?', t.tomorrow_moves, t.id);
  }
  if (t.project_step_id) {
    d.runSync('UPDATE project_step SET done = ?, updated_at = ? WHERE id = ?', t.done ? 1 : 0, nowIso(), t.project_step_id);
  }
}

/**
 * Okido 15: count one more move to tomorrow for this task (phone only, never synced).
 * Call it whenever a task is moved to tomorrow.
 */
export function recordMoveToTomorrow(taskId: string) {
  getDb().runSync('UPDATE task SET tomorrow_moves = tomorrow_moves + 1 WHERE id = ?', taskId);
}

export function renameTask(id: string, text: string, today?: string) {
  const v = text.trim();
  if (!v) return;
  // A repeating task: the new name applies from this day on (earlier copies keep theirs).
  const rt = getTask(id);
  if (rt?.repeat_rule_id && today) {
    const old = getRule(rt.repeat_rule_id);
    if (old) {
      const day = changeDay(rt, today);
      const plan = planRename(old, day, v);
      getDb().withTransactionSync(() => {
        if (plan.kind === 'update') {
          updateRule(old.id!, plan.rule);
          getDb().runSync(
            `UPDATE task SET text = ?, updated_at = ? WHERE repeat_rule_id = ? AND list = 'day' AND date > ? AND done = 0`,
            v, nowIso(), old.id!, day,
          );
        } else if (plan.kind === 'split') {
          endRule(old.id!, plan.ended_on);
          removeLaterCopies(old.id!, day);
          const created = insertRule(plan.rule);
          inheritCardOrder(created, old.id!);
          getDb().runSync('UPDATE task SET repeat_rule_id = ?, updated_at = ? WHERE id = ?', created, nowIso(), id);
        } else if (plan.kind === 'end') {
          endRule(old.id!, plan.ended_on);
          removeLaterCopies(old.id!, day);
        }
      });
    }
  }
  // A habit line with a choice keeps its habit; for ordinary tasks the text is the name.
  getDb().runSync('UPDATE task SET text = ?, choice_text = NULL, updated_at = ? WHERE id = ? AND habit_id IS NULL', v, nowIso(), id);
  const t = getTask(id);
  if (t?.project_step_id) {
    getDb().runSync('UPDATE project_step SET text = ?, updated_at = ? WHERE id = ?', v, nowIso(), t.project_step_id);
  }
}

function endPosition(list: 'day' | 'next' | 'someday', date: string | null): number {
  const m = getDb().getFirstSync<{ m: number | null }>(
    list === 'day'
      ? `SELECT MAX(position) AS m FROM task WHERE list = 'day' AND date = ? AND deleted_at IS NULL`
      : `SELECT MAX(position) AS m FROM task WHERE list = ? AND deleted_at IS NULL`,
    list === 'day' ? date : list,
  )?.m;
  return (m ?? -1) + 1;
}

/**
 * Move a task (task sheet "Move to", Later swipes). Returns the task as it was, for Undo,
 * and the day it landed on (for the message).
 */
export function moveTask(
  id: string,
  target: MoveTarget,
  today: string,
  date?: string,
): { before: Task; landedOn: string | null } | null {
  const before = getTask(id);
  if (!before) return null;
  const probe = planMove(before, target, { today, endPosition: 0, date });
  const patch = planMove(before, target, { today, endPosition: endPosition(probe.list ?? 'day', probe.date ?? null), date });
  if (patch.list === 'day' && patch.date) ensureDay(patch.date, today);
  // A copy of a repeating task that leaves its day: only this copy moves; the exception
  // keeps the rule from making it again on that day.
  const occ = before.occurrence_date;
  if (before.repeat_rule_id && occ && before.list === 'day' && patch.date !== occ) {
    const has = getDb().getFirstSync('SELECT id FROM repeat_exception WHERE repeat_rule_id = ? AND occurrence_date = ?', before.repeat_rule_id, occ);
    if (!has) addException(before.repeat_rule_id, occ, 'moved');
  }
  getDb().runSync(
    'UPDATE task SET list = ?, date = ?, position = ?, is_highlight = 0, came_from_date = ?, updated_at = ? WHERE id = ?',
    patch.list ?? before.list,
    patch.date ?? null,
    patch.position ?? 0,
    patch.came_from_date ?? null,
    nowIso(),
    id,
  );
  return { before, landedOn: patch.date ?? null };
}

/**
 * Weekly review: put a task on a chosen day (it lands on that day's first free line, after
 * what is there). Returns the task as it was.
 */
export function putOnDay(id: string, date: string, today: string): Task | null {
  const before = getTask(id);
  if (!before) return null;
  ensureDay(date, today);
  getDb().runSync(
    `UPDATE task SET list = 'day', date = ?, position = ?, is_highlight = 0, came_from_date = NULL, updated_at = ? WHERE id = ?`,
    date,
    endPosition('day', date),
    nowIso(),
    id,
  );
  return before;
}

/** For the habit sheet: "A habit, from your resolution <name>" and the rhythm. */
export function habitInfo(habitId: string): { resolutionName: string; rhythm: string } | null {
  const r = getDb().getFirstSync<HabitRow & { r_name: string }>(
    'SELECT h.*, r.name AS r_name FROM habit h JOIN resolution r ON r.id = h.resolution_id WHERE h.id = ?',
    habitId,
  );
  if (!r) return null;
  const h = toHabit(r);
  return { resolutionName: r.r_name, rhythm: habitRhythmText(h) };
}

// ---------- Later: Next and Someday ----------

/** Open tasks on Next or Someday, in their order. */
export function listTasks(list: 'next' | 'someday'): Task[] {
  return getDb()
    .getAllSync<TaskRow>(
      `SELECT * FROM task WHERE list = ? AND done = 0 AND deleted_at IS NULL ORDER BY position, created_at`,
      list,
    )
    .map(toTask);
}

/** "Add a task" on Next or Someday: added by hand, so no "from" label; lands last. */
export function addListTask(list: 'next' | 'someday', text: string): string {
  return insertTask({ text: text.trim(), list, date: null, position: endPosition(list, null) });
}

// ---------- projects ----------

export type Project = {
  id: string;
  name: string;
  by_when: string | null;
  /** 'active' = the front burner, 'parked' = the back burner, 'done' = closed (docs/11-burners.md). */
  status: 'active' | 'parked' | 'done';
  created_at: string;
  updated_at: string;
  stepCount: number;
  openCount: number;
};

export type ProjectStep = {
  id: string;
  project_id: string;
  position: number;
  text: string;
  done: boolean;
  planned_date: string | null;
  /** Phone only (Okido 13): when the step was ticked; null while open. */
  done_at?: string | null;
};

type StepRow = Omit<ProjectStep, 'done'> & { done: number };
const toStep = (r: StepRow): ProjectStep => ({ ...r, done: !!r.done });

/** Every project that is not closed: the front burner(s) first, then the back burner, oldest first. */
export function listProjects(): Project[] {
  return getDb().getAllSync<Project>(
    `SELECT p.id, p.name, p.by_when, p.status, p.created_at, p.updated_at,
       (SELECT COUNT(*) FROM project_step s WHERE s.project_id = p.id) AS stepCount,
       (SELECT COUNT(*) FROM project_step s WHERE s.project_id = p.id AND s.done = 0) AS openCount
     FROM project p WHERE p.status <> 'done'
     ORDER BY CASE p.status WHEN 'active' THEN 0 ELSE 1 END, p.created_at`,
  );
}

export function getProject(id: string): Project | null {
  return listProjects().find((p) => p.id === id) ?? null;
}

/**
 * Okido 13: what a project card needs to know whether it stands still: when it was made,
 * when a step was last ticked (null if never) and how many steps are open.
 */
export function projectActivity(id: string): { createdAt: string; lastTickedAt: string | null; openSteps: number } | null {
  return getDb().getFirstSync<{ createdAt: string; lastTickedAt: string | null; openSteps: number }>(
    `SELECT p.created_at AS createdAt,
       (SELECT MAX(s.done_at) FROM project_step s WHERE s.project_id = p.id AND s.done = 1) AS lastTickedAt,
       (SELECT COUNT(*) FROM project_step s WHERE s.project_id = p.id AND s.done = 0) AS openSteps
     FROM project p WHERE p.id = ?`,
    id,
  ) ?? null;
}

export function projectSteps(projectId: string): ProjectStep[] {
  return getDb()
    .getAllSync<StepRow>('SELECT * FROM project_step WHERE project_id = ? ORDER BY position, created_at', projectId)
    .map(toStep);
}

function insertStep(projectId: string, text: string, position: number): string {
  const id = newId();
  const now = nowIso();
  getDb().runSync(
    `INSERT INTO project_step (id, created_at, updated_at, project_id, position, text, done) VALUES (?, ?, ?, ?, ?, ?, 0)`,
    id, now, now, projectId, position, text.trim(),
  );
  return id;
}

/** "+ Add a project" on the shelf: a title on the back burner. No date, no to-dos. */
export function addBackBurner(name: string): string | null {
  const n = name.trim();
  if (!n) return null;
  const id = newId();
  const now = nowIso();
  getDb().runSync(
    "INSERT INTO project (id, created_at, updated_at, name, by_when, status) VALUES (?, ?, ?, ?, NULL, 'parked')",
    id, now, now, n,
  );
  return id;
}

export type StatusSnapshot = { id: string; status: 'active' | 'parked' | 'done' }[];

/**
 * Put a project on the front burner (Start, Swap, "Put on the front burner", the two-in-front
 * choice). Every other front burner goes to the back burner in the same transaction, so there is
 * never more than one. To-dos are kept as they are. Returns the statuses before, for Undo.
 */
export function bringForward(id: string): StatusSnapshot {
  const all = getDb().getAllSync<{ id: string; status: 'active' | 'parked' | 'done'; updated_at: string }>(
    'SELECT id, status, updated_at FROM project',
  );
  const plan = bringForwardPlan(all, id);
  const before = all.filter((p) => plan.some((c) => c.id === p.id)).map((p) => ({ id: p.id, status: p.status }));
  if (!plan.length) return before;
  const d = getDb();
  const now = nowIso();
  d.withTransactionSync(() => {
    plan.forEach((c) => d.runSync('UPDATE project SET status = ?, updated_at = ? WHERE id = ?', c.status, now, c.id));
  });
  return before;
}

/** Undo of bringForward, parkProject or closeProject: back to how they were. */
export function restoreStatuses(snapshot: StatusSnapshot) {
  const d = getDb();
  const now = nowIso();
  d.withTransactionSync(() => {
    snapshot.forEach((c) => d.runSync('UPDATE project SET status = ?, updated_at = ? WHERE id = ?', c.status, now, c.id));
  });
}

/** "Park it": back to the back burner, to-dos kept. */
export function parkProject(id: string): StatusSnapshot {
  const p = getProject(id);
  if (!p || p.status !== 'active') return [];
  getDb().runSync("UPDATE project SET status = 'parked', updated_at = ? WHERE id = ?", nowIso(), id);
  return [{ id, status: p.status }];
}

export function updateProject(id: string, name: string, byWhen: string | null) {
  const n = name.trim();
  if (!n) return;
  getDb().runSync('UPDATE project SET name = ?, by_when = ?, updated_at = ? WHERE id = ?', n, byWhen?.trim() || null, nowIso(), id);
}

/**
 * Okido 8: close a finished project. It leaves Later (and the front burner) but stays in the
 * data, synced, as status 'done'. Returns the status before, for Undo.
 */
export function closeProject(id: string): 'active' | 'parked' | null {
  const p = getProject(id);
  if (!p || p.status === 'done') return null;
  getDb().runSync("UPDATE project SET status = 'done', updated_at = ? WHERE id = ?", nowIso(), id);
  return p.status;
}

/** Undo of closeProject: back to how it was. */
export function reopenProject(id: string, status: 'active' | 'parked') {
  getDb().runSync('UPDATE project SET status = ?, updated_at = ? WHERE id = ?', status, nowIso(), id);
}

/** Delete a project and its steps (asked first). Tasks already on a day stay there. */
export function deleteProject(id: string) {
  getDb().runSync('DELETE FROM project WHERE id = ?', id);
}

export function addStep(projectId: string, text: string): string | null {
  const steps = projectSteps(projectId);
  if (!text.trim()) return null;
  const max = steps.reduce((m, s) => Math.max(m, s.position), -1);
  return insertStep(projectId, text, max + 1);
}

export function getStep(id: string): ProjectStep | null {
  const r = getDb().getFirstSync<StepRow>('SELECT * FROM project_step WHERE id = ?', id);
  return r ? toStep(r) : null;
}

/** Write a step back exactly as it was (Undo); re-inserts it if it was deleted. */
export function restoreStep(s: ProjectStep) {
  getDb().runSync(
    `INSERT INTO project_step (id, created_at, updated_at, project_id, position, text, done, planned_date, done_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET position = excluded.position, text = excluded.text, done = excluded.done,
       planned_date = excluded.planned_date, updated_at = excluded.updated_at`,
    s.id, nowIso(), nowIso(), s.project_id, s.position, s.text, s.done ? 1 : 0, s.planned_date, s.done ? (s.done_at ?? null) : null,
  );
}

export function updateStepText(id: string, text: string) {
  const v = text.trim();
  if (!v) return;
  const d = getDb();
  d.runSync('UPDATE project_step SET text = ?, updated_at = ? WHERE id = ?', v, nowIso(), id);
  // The copy on a day follows the step's name.
  d.runSync('UPDATE task SET text = ?, updated_at = ? WHERE project_step_id = ? AND deleted_at IS NULL', v, nowIso(), id);
}

export function setStepDone(id: string, done: boolean) {
  const now = nowIso();
  const d = getDb();
  d.runSync('UPDATE project_step SET done = ?, updated_at = ? WHERE id = ?', done ? 1 : 0, now, id);
  d.runSync(
    'UPDATE task SET done = ?, done_at = ?, updated_at = ? WHERE project_step_id = ? AND deleted_at IS NULL',
    done ? 1 : 0, done ? now : null, now, id,
  );
}

export function deleteStep(id: string) {
  getDb().runSync('DELETE FROM project_step WHERE id = ?', id);
}

/** "Make it next": the to-do moves to the first open place on the path. */
export function makeStepNext(stepId: string) {
  const step = getStep(stepId);
  if (!step) return;
  reorderSteps(makeNextOrder(projectSteps(step.project_id), stepId));
}

/** Move up / Move down (VoiceOver, the phone browser). */
export function moveStep(stepId: string, delta: -1 | 1) {
  const step = getStep(stepId);
  if (!step) return;
  const ids = projectSteps(step.project_id).map((s) => s.id);
  const next = moveInOrder(ids, stepId, delta);
  if (next !== ids) reorderSteps(next);
}

export function reorderSteps(orderedIds: string[]) {
  const d = getDb();
  const now = nowIso();
  d.withTransactionSync(() =>
    orderedIds.forEach((id, i) => d.runSync('UPDATE project_step SET position = ?, updated_at = ? WHERE id = ?', i, now, id)),
  );
}

/**
 * Put a to-do on a day (Put on today, Tomorrow, Pick a day…). Any open to-do can go, in any
 * order (docs/11-burners.md rule 3). A to-do that is already an open task (on a day, or carried
 * over to Next or Someday) moves to the new day: never a second copy.
 * Returns what is needed to undo it.
 */
export function planStep(
  stepId: string,
  date: string,
  today: string,
): { step: ProjectStep; task: Task | null; taskId: string } | null {
  const step = getStep(stepId);
  if (!step) return null;
  const d = getDb();
  const existing = d.getFirstSync<TaskRow>(
    `SELECT * FROM task WHERE project_step_id = ? AND deleted_at IS NULL AND done = 0
     ORDER BY list = 'day' DESC, created_at DESC`,
    stepId,
  );
  ensureDay(date, today);
  let taskId: string;
  if (existing) {
    taskId = existing.id;
    d.runSync(
      `UPDATE task SET list = 'day', date = ?, position = ?, is_highlight = 0, came_from_date = NULL, updated_at = ? WHERE id = ?`,
      date, endPosition('day', date), nowIso(), existing.id,
    );
  } else {
    taskId = insertTask({ text: step.text, list: 'day', date, position: endPosition('day', date) });
    d.runSync('UPDATE task SET project_step_id = ? WHERE id = ?', stepId, taskId);
  }
  d.runSync('UPDATE project_step SET planned_date = ?, updated_at = ? WHERE id = ?', date, nowIso(), stepId);
  return { step, task: existing ? toTask(existing) : null, taskId };
}

/** Undo planStep: the step and its day copy go back to how they were. */
export function unplanStep(r: { step: ProjectStep; task: Task | null; taskId: string }) {
  if (r.task) restoreTaskSnapshot(r.task);
  else getDb().runSync('DELETE FROM task WHERE id = ?', r.taskId);
  restoreStep(r.step);
}

/**
 * The one-time move again, after a sync (docs/11-burners.md, "The cut-off"): projects that
 * arrived from the server still active with a change from before the cut-off (a fresh browser,
 * whose migration ran on an empty database) go to the back burner as they did on every other
 * device. Changes after the cut-off are left alone. Returns how many moved.
 */
export function repeatBurnerMove(): number {
  return getDb().runSync(BURNER_MOVE_SQL).changes;
}

/** Someday → Project: the task becomes a title on the back burner (docs/11-burners.md, question 5). */
export function taskToBackBurner(taskId: string): { before: Task; projectId: string } | null {
  const before = getTask(taskId);
  if (!before) return null;
  const projectId = addBackBurner(before.text);
  if (!projectId) return null;
  deleteTask(taskId);
  return { before, projectId };
}

// ---------- front burner on Today ----------

/**
 * Project names for the tasks on a day that come from a project's to-do ("Renovation ›").
 * Closed projects give no mark.
 */
export function dayProjectMarks(date: string): Map<string, { projectId: string; name: string }> {
  const rows = getDb().getAllSync<{ taskId: string; projectId: string; name: string }>(
    `SELECT t.id AS taskId, p.id AS projectId, p.name AS name
     FROM task t JOIN project_step s ON s.id = t.project_step_id JOIN project p ON p.id = s.project_id
     WHERE t.list = 'day' AND t.date = ? AND t.deleted_at IS NULL AND p.status <> 'done'`,
    date,
  );
  return new Map(rows.map((r) => [r.taskId, { projectId: r.projectId, name: r.name }]));
}

/** Whether a task linked to one of this project's to-dos is on a day's card (done or not). */
export function projectOnDay(projectId: string, date: string): boolean {
  return !!getDb().getFirstSync(
    `SELECT 1 FROM task t JOIN project_step s ON s.id = t.project_step_id
     WHERE s.project_id = ? AND t.list = 'day' AND t.date = ? AND t.deleted_at IS NULL LIMIT 1`,
    projectId, date,
  );
}

const K_NUDGE_HIDDEN = 'burner_nudge_hidden_day';
const K_MOVED = 'burners_moved';
const K_MOVED_DAY = 'burners_moved_line_day';
const K_MOVED_CHOSEN = 'burners_moved_chosen';
const K_MOVED_PAGE = 'burners_moved_page_seen';

/** × on the nudge: hidden for the rest of this day (this device only, like other Okido notes). */
export function hideNudgeFor(day: string) {
  setMeta(K_NUDGE_HIDDEN, day);
}
export function nudgeHiddenOn(day: string): boolean {
  return getMeta(K_NUDGE_HIDDEN) === day;
}

/** The one-time move: how many projects were waiting when it ran here (0 when none, or a new install). */
export function burnersMovedCount(): number {
  return Number(getMeta(K_MOVED) ?? 0) || 0;
}
export function movedLineState(): { firstShownDay: string | null; chosen: boolean } {
  return { firstShownDay: getMeta(K_MOVED_DAY), chosen: getMeta(K_MOVED_CHOSEN) === '1' };
}
export function markMovedLineShown(day: string) {
  if (!getMeta(K_MOVED_DAY)) setMeta(K_MOVED_DAY, day);
}
export function markMovedChosen() {
  setMeta(K_MOVED_CHOSEN, '1');
}
/** Later › Projects says "Your projects are on the back burner." once. */
export function movedPageShows(): boolean {
  return burnersMovedCount() > 0 && getMeta(K_MOVED_PAGE) !== '1';
}
export function markMovedPageSeen() {
  setMeta(K_MOVED_PAGE, '1');
}
