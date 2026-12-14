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

/**
 * A real IANA time zone name ("Europe/Amsterdam", "America/New_York", "UTC"), as the phone's
 * Intl.DateTimeFormat().resolvedOptions().timeZone gives it. Returns the name, or null for
 * anything else (offsets like "+01:00", made-up names, very long text).
 */
export function cleanTimeZone(tz: unknown): string | null {
  if (typeof tz !== 'string' || tz.length === 0 || tz.length > 64) return null;
  if (!/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(tz)) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

/** Which kind of device sent a sync: the website, or a phone (anything else). */
export function clientKind(platform: unknown): 'phone' | 'web' {
  return platform === 'web' ? 'web' : 'phone';
}

export type SeenTimeZone = { platform: string; tz: string; seen_at: string | Date };

/**
 * The time zone the server uses for "today": the one the phone sent last (the phone is where
 * the owner's day happens), else the website's, else the configured fallback.
 */
export function pickTimeZone(seen: SeenTimeZone[], fallback: string): string {
  const latest = (kind: string) =>
    seen
      .filter((s) => s.platform === kind && cleanTimeZone(s.tz))
      .sort((a, b) => new Date(b.seen_at).getTime() - new Date(a.seen_at).getTime())[0]?.tz;
  return latest('phone') ?? latest('web') ?? fallback;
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

// ---------- birthdays and "Good to know" notes ----------

/** A birthday as the phone and the server exchange it. */
export type BirthdayRow = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  day: number;
  month: number;
  birth_year: number | null;
  deleted_at: string | null;
  source: 'owner' | 'claude';
};

/** A "Good to know" note as the phone and the server exchange it (one day: from = until). */
export type NoteRow = {
  id: string;
  created_at: string;
  updated_at: string;
  text: string;
  from_date: string;
  until_date: string;
  repeats_yearly: number;
  hidden_on: string | null;
  deleted_at: string | null;
  source: 'owner' | 'claude';
};

export const BIRTHDAY_COLUMNS = ['id', 'created_at', 'updated_at', 'name', 'day', 'month', 'birth_year', 'deleted_at'] as const;
export const NOTE_COLUMNS = [
  'id', 'created_at', 'updated_at', 'text', 'from_date', 'until_date', 'repeats_yearly', 'hidden_on', 'deleted_at',
] as const;

export const MAX_NAME = 100;
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Is day/month a date that exists in some year (29 February counts)? */
export function validDayMonth(day: unknown, month: unknown): boolean {
  return Number.isInteger(day) && Number.isInteger(month) && (month as number) >= 1 && (month as number) <= 12 &&
    (day as number) >= 1 && (day as number) <= MONTH_DAYS[(month as number) - 1];
}

/** "16 March". */
export function dayMonthText(day: number, month: number): string {
  return `${day} ${MONTHS[month - 1]}`;
}

/** Does a birthday fall on this day? 29 February shows on 28 February in a year without it (as on the phone). */
export function birthdayFallsOn(day: number, month: number, dateKey: string): boolean {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (m === month && d === day) return true;
  return month === 2 && day === 29 && !isLeap(y) && m === 2 && d === 28;
}

/** The age someone turns in the year of `dateKey`, or null without a birth year (or before birth). */
export function ageOn(birthYear: number | null, dateKey: string): number | null {
  if (!birthYear) return null;
  const age = Number(dateKey.slice(0, 4)) - birthYear;
  return age >= 0 ? age : null;
}

export type AddBirthdayPlan =
  | { ok: true; name: string; day: number; month: number; birthYear: number | null }
  | { ok: false; error: string };

/** add_birthday(name, day, month, birth_year?): checked and cleaned. */
export function planAddBirthday(name: unknown, day: unknown, month: unknown, birthYear: unknown, today: string): AddBirthdayPlan {
  if (typeof name !== 'string') return { ok: false, error: 'The birthday needs a name.' };
  const clean = name.replace(/\s+/g, ' ').trim();
  if (!clean) return { ok: false, error: 'The birthday needs a name.' };
  if (clean.length > MAX_NAME) return { ok: false, error: `Keep the name under ${MAX_NAME} characters.` };
  if (!validDayMonth(day, month)) return { ok: false, error: 'That day and month do not exist (day 1–31, month 1–12).' };
  if (birthYear === undefined || birthYear === null) return { ok: true, name: clean, day: day as number, month: month as number, birthYear: null };
  const thisYear = Number(today.slice(0, 4));
  if (!Number.isInteger(birthYear) || (birthYear as number) < 1900 || (birthYear as number) > thisYear) {
    return { ok: false, error: `The birth year must be between 1900 and ${thisYear}, or left out.` };
  }
  if (day === 29 && month === 2 && !isLeap(birthYear as number)) {
    return { ok: false, error: `${birthYear} had no 29 February.` };
  }
  return { ok: true, name: clean, day: day as number, month: month as number, birthYear: birthYear as number };
}

/** Same person on the same day already stored (name ignoring case)? Then do not add it twice. */
export function isDuplicateBirthday(
  b: { name: string; day: number; month: number },
  existing: Pick<BirthdayRow, 'name' | 'day' | 'month' | 'deleted_at'>[],
): boolean {
  const n = b.name.toLowerCase();
  return existing.some((e) => !e.deleted_at && e.day === b.day && e.month === b.month && e.name.trim().toLowerCase() === n);
}

export type AddNotePlan = { ok: true; text: string; date: string; yearly: boolean } | { ok: false; error: string };

/** add_good_to_know(text, date, repeat_yearly?): a note for one day, today or later (up to a year ahead). */
export function planAddNote(text: unknown, date: unknown, yearly: unknown, today: string): AddNotePlan {
  if (typeof text !== 'string') return { ok: false, error: 'The note needs a text.' };
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return { ok: false, error: 'The note needs a text.' };
  if (clean.length > MAX_TEXT) return { ok: false, error: `Keep the note under ${MAX_TEXT} characters.` };
  if (!isDateKey(date)) return { ok: false, error: 'The date must look like 2026-12-31.' };
  if (date < today) return { ok: false, error: `${date} has passed (today is ${today}).` };
  if (date > addDays(today, 366)) return { ok: false, error: 'Pick a date within a year from today.' };
  return { ok: true, text: clean, date, yearly: yearly === true };
}

/** Same open note on the same day (text ignoring case)? Then do not add it twice. */
export function isDuplicateNote(text: string, existing: Pick<NoteRow, 'text' | 'deleted_at'>[]): boolean {
  const t = text.toLowerCase();
  return existing.some((e) => !e.deleted_at && e.text.trim().toLowerCase() === t);
}

/** The same date `n` years later; 29 February becomes 28 February in a year without it. */
export function shiftYears(key: string, n: number): string {
  const y = Number(key.slice(0, 4)) + n;
  let md = key.slice(5);
  if (md === '02-29' && !isLeap(y)) md = '02-28';
  return `${y}-${md}`;
}

/**
 * Does a note show on `day`? Inside its From–Until range (both ends included); a yearly note
 * also in the same range in every later year. Hiding for one day is the phone's business.
 */
export function noteOccursOn(n: Pick<NoteRow, 'from_date' | 'until_date' | 'repeats_yearly'>, day: string): boolean {
  if (n.from_date <= day && day <= n.until_date) return true;
  if (!n.repeats_yearly || day < n.from_date) return false;
  const years = Number(day.slice(0, 4)) - Number(n.from_date.slice(0, 4));
  for (const k of [years - 1, years]) {
    if (k < 1) continue;
    if (shiftYears(n.from_date, k) <= day && day <= shiftYears(n.until_date, k)) return true;
  }
  return false;
}

export type PushTable = 'task' | 'birthday' | 'good_to_know';

export type PushAny =
  | { table: 'task'; change: PushChange }
  | { table: 'birthday'; kind: 'row'; row: Omit<BirthdayRow, 'source'> }
  | { table: 'good_to_know'; kind: 'row'; row: Omit<NoteRow, 'source'> }
  | { table: 'birthday' | 'good_to_know'; kind: 'gone'; id: string; updated_at: string }
  | { table: RecordTable; kind: 'record'; id: string; updated_at: string; data: Record<string, unknown> }
  | { table: RecordTable; kind: 'gone'; id: string; updated_at: string };

/**
 * Everything else on the phone (resolutions, habits, projects, repeating tasks, settings,
 * reviews, milestones…), kept on the server as the phone's row, so a new install gets it all
 * back. The server does not read these rows; it only stores and returns them.
 */
export const RECORD_TABLES = [
  'resolution', 'habit', 'habit_change', 'repeat_rule', 'repeat_exception', 'project', 'project_step',
  'reminder', 'review_settings', 'weekly_review', 'review_bar', 'milestone', 'birthday_dismissal',
] as const;
export type RecordTable = (typeof RECORD_TABLES)[number];
const isRecordTable = (t: unknown): t is RecordTable => (RECORD_TABLES as readonly unknown[]).includes(t);
/** Largest row accepted, as JSON (a habit with its choices is well under this). */
export const MAX_RECORD_BYTES = 20_000;

function parseRecord(table: RecordTable, o: Record<string, unknown>): PushAny | null {
  if (typeof o.id !== 'string' || !o.id || o.id.length > 100) return null;
  if (typeof o.updated_at !== 'string' || !o.updated_at || o.updated_at.length > 40) return null;
  if (o.gone === true || o.gone === 1) return { table, kind: 'gone', id: o.id, updated_at: o.updated_at };
  const { table: _t, gone: _g, deleted_at: _d, ...data } = o;
  for (const v of Object.values(data)) {
    if (!(v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) return null;
  }
  if (JSON.stringify(data).length > MAX_RECORD_BYTES) return null;
  return { table, kind: 'record', id: o.id, updated_at: o.updated_at, data };
}

/**
 * Check one change sent by the phone, for any table. Without `table` it is a task (the way
 * phones before birthdays and notes synced send it).
 */
export function parseAnyChange(c: unknown): PushAny | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  const table = o.table ?? 'task';
  if (table === 'task') {
    const change = parseChange(c);
    return change ? { table: 'task', change } : null;
  }
  if (isRecordTable(table)) return parseRecord(table, o);
  if (table !== 'birthday' && table !== 'good_to_know') return null;
  if (typeof o.id !== 'string' || !o.id || o.id.length > 100) return null;
  if (typeof o.updated_at !== 'string' || o.updated_at.length > 40) return null;
  if (o.gone === true || o.gone === 1) return { table, kind: 'gone', id: o.id, updated_at: o.updated_at };
  if (typeof o.created_at !== 'string' || o.created_at.length > 40) return null;
  if (!nullableText(o.deleted_at)) return null;
  const base = { id: o.id, created_at: o.created_at, updated_at: o.updated_at, deleted_at: (o.deleted_at as string | null) ?? null };
  if (table === 'birthday') {
    if (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 1000) return null;
    if (!validDayMonth(o.day, o.month)) return null;
    const by = o.birth_year ?? null;
    if (!(by === null || (Number.isInteger(by) && (by as number) >= 1800 && (by as number) <= 3000))) return null;
    return { table, kind: 'row', row: { ...base, name: o.name, day: o.day as number, month: o.month as number, birth_year: by as number | null } };
  }
  if (typeof o.text !== 'string' || o.text.length > 1000) return null;
  if (!isDateKey(o.from_date) || !isDateKey(o.until_date)) return null;
  if (!bit(o.repeats_yearly ?? 0)) return null;
  if (!(o.hidden_on === null || o.hidden_on === undefined || isDateKey(o.hidden_on))) return null;
  return {
    table,
    kind: 'row',
    row: {
      ...base,
      text: o.text,
      from_date: o.from_date,
      until_date: o.until_date,
      repeats_yearly: toBit(o.repeats_yearly),
      hidden_on: (o.hidden_on as string | null | undefined) ?? null,
    },
  };
}

// ---------- projects (front burner and back burner, docs/11-burners.md) ----------

/**
 * A project as the phone stores it (table `project`, synced as a sync_record row):
 * status 'active' = the front burner (at most one), 'parked' = the back burner, 'done' = closed.
 * `source` lives only on the server (the phone has no such column and leaves it out): 'claude'
 * for a title Claude added, kept when the phone sends the row back.
 */
export type ProjectRecord = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  by_when: string | null;
  status: 'active' | 'parked' | 'done';
  source?: string;
};

/** A to-do of a project as the phone stores it (table `project_step`). */
export type StepRecord = {
  id: string;
  project_id: string;
  position: number;
  text: string;
  done: number;
  planned_date: string | null;
};

export type AddProjectPlan = { ok: true; name: string } | { ok: false; error: string };

/** add_project(title): a back-burner title only, one line, under MAX_TEXT characters. */
export function planAddProject(name: unknown): AddProjectPlan {
  if (typeof name !== 'string') return { ok: false, error: 'The project needs a title.' };
  const clean = name.replace(/\s+/g, ' ').trim();
  if (!clean) return { ok: false, error: 'The project needs a title.' };
  if (clean.length > MAX_TEXT) return { ok: false, error: `Keep the title under ${MAX_TEXT} characters.` };
  return { ok: true, name: clean };
}

/** A project still on a burner (front or back) with this title, case and spaces ignored. Closed ones do not count. */
export function sameProject<T extends Pick<ProjectRecord, 'name' | 'status'>>(name: string, projects: T[]): T | null {
  const key = name.replace(/\s+/g, ' ').trim().toLowerCase();
  return projects.find((p) => p.status !== 'done' && p.name.replace(/\s+/g, ' ').trim().toLowerCase() === key) ?? null;
}

/**
 * The row add_project writes, in exactly the phone's column shape (id, created_at, updated_at,
 * name, by_when, status) so the phone applies it like its own; plus `source` for the server.
 */
export function claudeProjectRecord(id: string, name: string, iso: string): ProjectRecord {
  return { id, created_at: iso, updated_at: iso, name, by_when: null, status: 'parked', source: 'claude' };
}

/** The front burner first (latest change first, as the phone shows it), then the back burner, oldest first. */
export function splitBurners<T extends Pick<ProjectRecord, 'status' | 'updated_at' | 'created_at' | 'id'>>(projects: T[]): { front: T[]; back: T[] } {
  const front = projects
    .filter((p) => p.status === 'active')
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : a.id < b.id ? -1 : 1));
  const back = projects
    .filter((p) => p.status === 'parked')
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  return { front, back };
}
