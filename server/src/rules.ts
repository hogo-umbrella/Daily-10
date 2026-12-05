// Pure rules for tasks from Claude and for sync. No database here, so they are easy to test.

export type TaskList = 'day' | 'next' | 'someday';

/** A task row as the phone and the server exchange it (mirrors the phone's SQLite row). */
export type TaskRow = {
  id: string;
  created_at: string;
  updated_at: string;
  text: string;
  list: TaskList;
  date: string | null;
  position: number;
  is_highlight: number;
  done: number;
  done_at: string | null;
  came_from_date: string | null;
  habit_id: string | null;
  choice_text: string | null;
  skipped: number;
  repeat_rule_id: string | null;
  occurrence_date: string | null;
  project_step_id: string | null;
  deleted_at: string | null;
  source: 'owner' | 'claude';
};

/** The columns the phone may send (everything except source). */
export const TASK_COLUMNS = [
  'id', 'created_at', 'updated_at', 'text', 'list', 'date', 'position', 'is_highlight', 'done',
  'done_at', 'came_from_date', 'habit_id', 'choice_text', 'skipped', 'repeat_rule_id',
  'occurrence_date', 'project_step_id', 'deleted_at',
] as const;

export const MAX_TEXT = 200;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Today's date key ("YYYY-MM-DD") in a time zone. */
export function todayIn(tz: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export type AddTaskPlan =
  | { ok: true; text: string; list: 'day' | 'next'; date: string | null }
  | { ok: false; error: string };

/**
 * add_task(text, date?): with a date the task goes on that day's card, without a date to Next.
 * The text is cleaned (one line, trimmed). A date must be today or later (up to a year ahead):
 * a task on a passed day would only be moved to Next by the midnight rule.
 */
export function planAddTask(text: unknown, date: unknown, today: string): AddTaskPlan {
  if (typeof text !== 'string') return { ok: false, error: 'The task needs a text.' };
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return { ok: false, error: 'The task needs a text.' };
  if (clean.length > MAX_TEXT) return { ok: false, error: `Keep the task under ${MAX_TEXT} characters.` };
  if (date === undefined || date === null || date === '') return { ok: true, text: clean, list: 'next', date: null };
  if (!isDateKey(date)) return { ok: false, error: 'The date must look like 2026-12-31.' };
  if (date < today) return { ok: false, error: `${date} has passed (today is ${today}). Leave the date out to put it in Next.` };
  if (date > addDays(today, 366)) return { ok: false, error: 'Pick a date within a year from today.' };
  return { ok: true, text: clean, list: 'day', date };
}

/** Same task already waiting there (open, not deleted, same text ignoring case)? Then do not add it twice. */
export function isDuplicate(text: string, existing: Pick<TaskRow, 'text' | 'done' | 'deleted_at'>[]): boolean {
  const t = text.toLowerCase();
  return existing.some((e) => !e.done && !e.deleted_at && e.text.trim().toLowerCase() === t);
}

/**
 * Last write wins: a change from the phone replaces what the server has only when it is at
 * least as new. Equal times win so a retried push is harmless.
 */
export function incomingWins(incomingUpdatedAt: string, existingUpdatedAt: string | null): boolean {
  return existingUpdatedAt === null || incomingUpdatedAt >= existingUpdatedAt;
}

/**
 * The source of a stored task never changes: a task Claude added stays "from Claude" even when
 * the owner edits it on the phone, and the phone can never make a task look like Claude's.
 */
export function sourceAfterPush(existing: 'owner' | 'claude' | null): 'owner' | 'claude' {
  return existing ?? 'owner';
}

export type PushChange = { kind: 'row'; row: Omit<TaskRow, 'source'> } | { kind: 'gone'; id: string; updated_at: string };

const nullableText = (v: unknown) => v === null || v === undefined || typeof v === 'string';
const bit = (v: unknown) => v === 0 || v === 1 || v === true || v === false;
const toBit = (v: unknown) => (v === 1 || v === true ? 1 : 0);

/** Check one change sent by the phone. Returns null when it is not acceptable. */
export function parseChange(c: unknown): PushChange | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id || o.id.length > 100) return null;
  if (typeof o.updated_at !== 'string' || o.updated_at.length > 40) return null;
  if (o.gone === true || o.gone === 1) return { kind: 'gone', id: o.id, updated_at: o.updated_at };
  if (typeof o.created_at !== 'string') return null;
  if (typeof o.text !== 'string' || o.text.length > 1000) return null;
  if (o.list !== 'day' && o.list !== 'next' && o.list !== 'someday') return null;
  if (!(o.date === null || o.date === undefined || isDateKey(o.date))) return null;
  if (typeof o.position !== 'number' || !Number.isFinite(o.position)) return null;
  for (const k of ['is_highlight', 'done', 'skipped']) if (!bit(o[k] ?? 0)) return null;
  for (const k of ['done_at', 'came_from_date', 'habit_id', 'choice_text', 'repeat_rule_id', 'occurrence_date', 'project_step_id', 'deleted_at']) {
    if (!nullableText(o[k])) return null;
  }
  return {
    kind: 'row',
    row: {
      id: o.id,
      created_at: o.created_at,
      updated_at: o.updated_at,
      text: o.text,
      list: o.list,
      date: (o.date as string | null | undefined) ?? null,
      position: Math.round(o.position),
      is_highlight: toBit(o.is_highlight),
      done: toBit(o.done),
      done_at: (o.done_at as string | null) ?? null,
      came_from_date: (o.came_from_date as string | null) ?? null,
      habit_id: (o.habit_id as string | null) ?? null,
      choice_text: (o.choice_text as string | null) ?? null,
      skipped: toBit(o.skipped),
      repeat_rule_id: (o.repeat_rule_id as string | null) ?? null,
      occurrence_date: (o.occurrence_date as string | null) ?? null,
      project_step_id: (o.project_step_id as string | null) ?? null,
      deleted_at: (o.deleted_at as string | null) ?? null,
    },
  };
}
