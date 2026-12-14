// Storage on the server: what Claude may read and add (tasks, birthdays, "Good to know" notes),
// and the phone's sync.
import { randomUUID } from 'node:crypto';
import type { Db } from './db.js';
import {
  claudeRuleRecord,
  occursOn,
  ruleFromRecord,
  ruleIsActive,
  sameText,
  type ClaudeRepeat,
  type ServerRule,
} from './repeatRules.js';
import {
  ageOn,
  cleanTimeZone,
  clientKind,
  pickTimeZone,
  type SeenTimeZone,
  BIRTHDAY_COLUMNS,
  birthdayFallsOn,
  isDuplicate,
  isDuplicateBirthday,
  isDuplicateNote,
  NOTE_COLUMNS,
  noteOccursOn,
  parseAnyChange,
  planAddBirthday,
  planAddNote,
  planAddTask,
  TASK_COLUMNS,
  type BirthdayRow,
  claudeProjectRecord,
  type NoteRow,
  planAddProject,
  type ProjectRecord,
  type PushChange,
  sameProject,
  splitBurners,
  type StepRecord,
  type RecordTable,
  type TaskRow,
} from './rules.js';

const fromDb = (r: Record<string, unknown>): TaskRow & { rev: number } => ({ ...(r as TaskRow), rev: Number(r.rev) });

/** The lines on a day's card, in order (deleted lines and habits set to "Not today" left out). */
export async function listDay(db: Db, date: string): Promise<TaskRow[]> {
  const { rows } = await db.query(
    `SELECT * FROM task WHERE list = 'day' AND date = $1 AND deleted_at IS NULL AND skipped = 0 ORDER BY position, created_at`,
    [date],
  );
  return rows.map(fromDb);
}

/** What waits in Next (open tasks only), in order. */
export async function listNext(db: Db): Promise<TaskRow[]> {
  const { rows } = await db.query(
    `SELECT * FROM task WHERE list = 'next' AND done = 0 AND deleted_at IS NULL ORDER BY position, created_at`,
  );
  return rows.map(fromDb);
}

export type AddResult =
  | { ok: true; created: boolean; task: TaskRow; repeating?: ServerRule }
  | { ok: false; error: string };

/** add_task: always source = claude; a day's card with a date, Next without. Never edits other tasks. */
export async function addClaudeTask(db: Db, text: unknown, date: unknown, today: string, now = new Date()): Promise<AddResult> {
  const plan = planAddTask(text, date, today);
  if (!plan.ok) return plan;
  const here = plan.list === 'day' ? await listDay(db, plan.date!) : await listNext(db);
  if (isDuplicate(plan.text, here)) {
    const same = here.find((t) => t.text.trim().toLowerCase() === plan.text.toLowerCase())!;
    return { ok: true, created: false, task: same };
  }
  if (plan.list === 'day') {
    const repeating = (await repeatsDueOn(db, plan.date!, today)).find((r) => sameText(r.text, plan.text));
    if (repeating) return { ok: true, created: false, task: virtualTask(repeating, plan.date!), repeating };
  }
  const { rows: maxRows } = await db.query<{ m: number | null }>(
    plan.list === 'day'
      ? `SELECT MAX(position) AS m FROM task WHERE list = 'day' AND date = $1 AND deleted_at IS NULL`
      : `SELECT MAX(position) AS m FROM task WHERE list = 'next' AND deleted_at IS NULL`,
    plan.list === 'day' ? [plan.date] : [],
  );
  const position = (maxRows[0]?.m ?? -1) + 1;
  const iso = now.toISOString();
  const { rows } = await db.query(
    `INSERT INTO task (id, created_at, updated_at, text, list, date, position, source, rev)
     VALUES ($1, $2, $2, $3, $4, $5, $6, 'claude', nextval('task_rev')) RETURNING *`,
    [randomUUID(), iso, plan.text, plan.list, plan.date, position],
  );
  return { ok: true, created: true, task: fromDb(rows[0]) };
}

// ---------- birthdays and notes ----------

const birthdayFromDb = (r: Record<string, unknown>): BirthdayRow & { rev: number } => ({
  ...(r as BirthdayRow),
  day: Number(r.day),
  month: Number(r.month),
  birth_year: r.birth_year === null || r.birth_year === undefined ? null : Number(r.birth_year),
  rev: Number(r.rev),
});
const noteFromDb = (r: Record<string, unknown>): NoteRow & { rev: number } => ({
  ...(r as NoteRow),
  repeats_yearly: Number(r.repeats_yearly),
  rev: Number(r.rev),
});
function recordFromDb(r: Record<string, unknown>): RecordOut & { rev: number } {
  const data = (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as Record<string, unknown>;
  return {
    ...data,
    table: String(r.tbl),
    id: String(r.id),
    updated_at: String(r.updated_at),
    deleted_at: (r.deleted_at as string | null) ?? null,
    rev: Number(r.rev),
  };
}

const strip = <T extends { rev: number }>({ rev: _rev, ...r }: T) => r;

export type DayBirthday = BirthdayRow & { age: number | null };

/** Every stored birthday (not deleted), in calendar order. */
export async function listBirthdays(db: Db): Promise<BirthdayRow[]> {
  const { rows } = await db.query(`SELECT * FROM birthday WHERE deleted_at IS NULL ORDER BY month, day, name`);
  return rows.map((r) => strip(birthdayFromDb(r)));
}

/** The birthdays on a day (29 February also on 28 February in a year without it), with the age turned that year. */
export async function birthdaysOn(db: Db, date: string): Promise<DayBirthday[]> {
  return (await listBirthdays(db))
    .filter((b) => birthdayFallsOn(b.day, b.month, date))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((b) => ({ ...b, age: ageOn(b.birth_year, date) }));
}

/** The "Good to know" notes that show on a day (yearly ones in every later year too). */
export async function notesOn(db: Db, date: string): Promise<NoteRow[]> {
  const { rows } = await db.query(`SELECT * FROM good_to_know WHERE deleted_at IS NULL ORDER BY until_date, created_at`);
  return rows.map((r) => strip(noteFromDb(r))).filter((n) => noteOccursOn(n, date));
}

export type AddBirthdayResult = { ok: true; created: boolean; birthday: BirthdayRow } | { ok: false; error: string };

/** add_birthday: source = claude; the same name on the same day and month is not stored twice. */
export async function addClaudeBirthday(
  db: Db,
  input: { name: unknown; day: unknown; month: unknown; birthYear?: unknown },
  today: string,
  now = new Date(),
): Promise<AddBirthdayResult> {
  const plan = planAddBirthday(input.name, input.day, input.month, input.birthYear, today);
  if (!plan.ok) return plan;
  const existing = await listBirthdays(db);
  if (isDuplicateBirthday(plan, existing)) {
    const same = existing.find(
      (e) => e.day === plan.day && e.month === plan.month && e.name.trim().toLowerCase() === plan.name.toLowerCase(),
    )!;
    return { ok: true, created: false, birthday: same };
  }
  const iso = now.toISOString();
  const { rows } = await db.query(
    `INSERT INTO birthday (id, created_at, updated_at, name, day, month, birth_year, source, rev)
     VALUES ($1, $2, $2, $3, $4, $5, $6, 'claude', nextval('task_rev')) RETURNING *`,
    [randomUUID(), iso, plan.name, plan.day, plan.month, plan.birthYear],
  );
  return { ok: true, created: true, birthday: strip(birthdayFromDb(rows[0])) };
}

export type AddNoteResult = { ok: true; created: boolean; note: NoteRow } | { ok: false; error: string };

/** add_good_to_know: a note for one day (from = until), source = claude; the same text on that day is not stored twice. */
export async function addClaudeNote(
  db: Db,
  input: { text: unknown; date: unknown; yearly?: unknown },
  today: string,
  now = new Date(),
): Promise<AddNoteResult> {
  const plan = planAddNote(input.text, input.date, input.yearly, today);
  if (!plan.ok) return plan;
  const here = await notesOn(db, plan.date);
  if (isDuplicateNote(plan.text, here)) {
    const same = here.find((n) => n.text.trim().toLowerCase() === plan.text.toLowerCase())!;
    return { ok: true, created: false, note: same };
  }
  const iso = now.toISOString();
  const { rows } = await db.query(
    `INSERT INTO good_to_know (id, created_at, updated_at, text, from_date, until_date, repeats_yearly, source, rev)
     VALUES ($1, $2, $2, $3, $4, $4, $5, 'claude', nextval('task_rev')) RETURNING *`,
    [randomUUID(), iso, plan.text, plan.date, plan.yearly ? 1 : 0],
  );
  return { ok: true, created: true, note: strip(noteFromDb(rows[0])) };
}

// ---------- sync ----------

type SyncTable = 'task' | 'birthday' | 'good_to_know';

function upsertSql(table: SyncTable, columns: readonly string[], insertSource?: string) {
  const cols = columns.join(', ') + (insertSource ? ', source' : '');
  const vals = columns.map((_, i) => `$${i + 1}`).join(', ') + (insertSource ? `, ${insertSource}` : '');
  const updates = columns
    .filter((c) => c !== 'id' && c !== 'created_at')
    .map((c) => `${c} = EXCLUDED.${c}`)
    .join(', ');
  // source is left out of the insert (defaults to 'owner', or insertSource) and of the update (never changes).
  return `INSERT INTO ${table} (${cols}, rev) VALUES (${vals}, nextval('task_rev'))
       ON CONFLICT (id) DO UPDATE SET ${updates}, rev = nextval('task_rev')
       WHERE ${table}.updated_at <= EXCLUDED.updated_at`;
}
/**
 * A new task from the phone is the owner's, except a copy of a repeating task Claude added: the
 * phone makes those lines itself, and they are "from Claude" like the rule (checked here, so a
 * phone still cannot make a task look like Claude's).
 */
const RULE_PARAM = `$${TASK_COLUMNS.indexOf('repeat_rule_id') + 1}`;
const TASK_UPSERT = upsertSql(
  'task',
  TASK_COLUMNS,
  `CASE WHEN EXISTS (SELECT 1 FROM sync_record WHERE tbl = 'repeat_rule' AND id = ${RULE_PARAM}::text AND data->>'source' = 'claude')
   THEN 'claude' ELSE 'owner' END`,
);
const BIRTHDAY_UPSERT = upsertSql('birthday', BIRTHDAY_COLUMNS);
const NOTE_UPSERT = upsertSql('good_to_know', NOTE_COLUMNS);

async function markGone(db: Db, table: SyncTable, id: string, updatedAt: string) {
  await db.query(
    `UPDATE ${table} SET deleted_at = COALESCE(deleted_at, $2), updated_at = $2, rev = nextval('task_rev')
     WHERE id = $1 AND updated_at <= $2`,
    [id, updatedAt],
  );
}

async function pushTask(db: Db, c: PushChange) {
  if (c.kind === 'gone') return markGone(db, 'task', c.id, c.updated_at);
  await db.query(TASK_UPSERT, TASK_COLUMNS.map((k) => c.row[k]));
}

/**
 * Store the phone's changes (tasks, birthdays and notes). Each row is written only if it is at
 * least as new as the server's copy (last write wins). A new row from the phone is the owner's;
 * the source of an existing row is never changed. A "gone" change (deleted for good on the
 * phone) marks the row deleted. Returns how many changes were accepted and how many were
 * refused as malformed.
 */
export async function pushChanges(db: Db, changes: unknown[]): Promise<{ accepted: number; refused: number }> {
  let accepted = 0;
  let refused = 0;
  for (const raw of changes) {
    const c = parseAnyChange(raw);
    if (!c) {
      refused++;
      continue;
    }
    if (c.table === 'task') await pushTask(db, c.change);
    else if (c.kind === 'record') await pushRecord(db, c.table, c.id, c.updated_at, c.data);
    else if (c.kind === 'gone' && isRecord(c.table)) await recordGone(db, c.table, c.id, c.updated_at);
    else if (c.kind === 'gone') await markGone(db, c.table as SyncTable, c.id, c.updated_at);
    else if (c.table === 'birthday') await db.query(BIRTHDAY_UPSERT, BIRTHDAY_COLUMNS.map((k) => c.row[k]));
    else await db.query(NOTE_UPSERT, NOTE_COLUMNS.map((k) => c.row[k]));
    accepted++;
  }
  return { accepted, refused };
}

const isRecord = (t: string): t is RecordTable => t !== 'task' && t !== 'birthday' && t !== 'good_to_know';

/**
 * Store a phone row (last write wins, like tasks). A row deleted earlier comes back if newer.
 * A repeat rule and a project keep their source like a task does: a new one from the phone is
 * the owner's, and one Claude added stays "from Claude" whatever the phone sends (the phone has
 * no source column on projects, and older builds leave it out on rules).
 */
async function pushRecord(db: Db, table: RecordTable, id: string, updatedAt: string, data: Record<string, unknown>) {
  const keepsSource = table === 'repeat_rule' || table === 'project';
  const stored = keepsSource ? { ...data, source: 'owner' } : data;
  await db.query(
    `INSERT INTO sync_record (tbl, id, updated_at, data, deleted_at, rev) VALUES ($1, $2, $3, $4, NULL, nextval('task_rev'))
     ON CONFLICT (tbl, id) DO UPDATE SET updated_at = EXCLUDED.updated_at,
       data = CASE WHEN $5::boolean
         THEN EXCLUDED.data || jsonb_build_object('source', COALESCE(sync_record.data->>'source', 'owner'))
         ELSE EXCLUDED.data END,
       deleted_at = NULL, rev = nextval('task_rev')
     WHERE sync_record.updated_at <= EXCLUDED.updated_at`,
    [table, id, updatedAt, JSON.stringify(stored), keepsSource],
  );
}

async function recordGone(db: Db, table: RecordTable, id: string, updatedAt: string) {
  await db.query(
    `UPDATE sync_record SET deleted_at = COALESCE(deleted_at, $3), updated_at = $3, rev = nextval('task_rev')
     WHERE tbl = $1 AND id = $2 AND updated_at <= $3`,
    [table, id, updatedAt],
  );
}

/** A stored phone row as it goes back to a phone: its columns, plus table and deleted_at. */
export type RecordOut = Record<string, unknown> & { table: string; id: string; updated_at: string; deleted_at: string | null };

export const PULL_LIMIT = 500;

export type Pulled = {
  rows: TaskRow[];
  birthdays: BirthdayRow[];
  notes: NoteRow[];
  records: RecordOut[];
  cursor: number;
  more: boolean;
};

/**
 * Every row changed after `cursor` (tasks, birthdays, notes), oldest change first, at most
 * PULL_LIMIT in all, and the new cursor. Tasks stay in `rows`, so a phone that only knows tasks
 * keeps working (it skips the rest).
 */
export async function pullSince(db: Db, cursor: number): Promise<Pulled> {
  const get = async (table: SyncTable) =>
    (await db.query(`SELECT * FROM ${table} WHERE rev > $1 ORDER BY rev LIMIT $2`, [cursor, PULL_LIMIT + 1])).rows;
  const all = [
    ...(await get('task')).map((r) => ({ t: 'task' as const, r: fromDb(r) })),
    ...(await get('birthday')).map((r) => ({ t: 'birthday' as const, r: birthdayFromDb(r) })),
    ...(await get('good_to_know')).map((r) => ({ t: 'note' as const, r: noteFromDb(r) })),
    ...(
      await db.query(`SELECT tbl, id, updated_at, data, deleted_at, rev FROM sync_record WHERE rev > $1 ORDER BY rev LIMIT $2`, [
        cursor,
        PULL_LIMIT + 1,
      ])
    ).rows.map((r) => ({ t: 'record' as const, r: recordFromDb(r) })),
  ].sort((a, b) => a.r.rev - b.r.rev);
  const more = all.length > PULL_LIMIT;
  const page = all.slice(0, PULL_LIMIT);
  const next = page.length ? page[page.length - 1].r.rev : cursor;
  return {
    rows: page.filter((x) => x.t === 'task').map((x) => strip(x.r) as TaskRow),
    birthdays: page.filter((x) => x.t === 'birthday').map((x) => strip(x.r) as BirthdayRow),
    notes: page.filter((x) => x.t === 'note').map((x) => strip(x.r) as NoteRow),
    records: page.filter((x) => x.t === 'record').map((x) => strip(x.r) as RecordOut),
    cursor: next,
    more,
  };
}

// ---------- repeating tasks (rules stored as the phone's repeat_rule rows) ----------

/** Every repeat rule the server holds (not deleted, readable), oldest first. */
export async function listRules(db: Db): Promise<ServerRule[]> {
  const { rows } = await db.query<{ id: string; data: unknown }>(
    `SELECT id, data FROM sync_record WHERE tbl = 'repeat_rule' AND deleted_at IS NULL ORDER BY data->>'created_at', id`,
  );
  const out: ServerRule[] = [];
  for (const r of rows) {
    const data = (typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as Record<string, unknown>;
    const rule = ruleFromRecord(r.id, data ?? {});
    if (rule) out.push(rule);
  }
  return out;
}

/** The rules still running from today on (not stopped, a day still to come). */
export async function activeRules(db: Db, today: string): Promise<ServerRule[]> {
  return (await listRules(db)).filter((r) => ruleIsActive(r, today));
}

/**
 * Repeating tasks that fall on `date` and have no line there yet: the phone makes that line
 * when the day is opened or reached, so until then the server shows the rule itself. Only for
 * today and later (a passed day shows what the phone left there). A day whose line already
 * exists (also a done, moved or deleted one) or was taken off ("Only today's") is left out.
 */
export async function repeatsDueOn(db: Db, date: string, today: string): Promise<ServerRule[]> {
  if (date < today) return [];
  const rules = (await listRules(db)).filter((r) => occursOn(r, date));
  if (!rules.length) return [];
  const { rows: copies } = await db.query<{ repeat_rule_id: string }>(
    `SELECT repeat_rule_id FROM task WHERE repeat_rule_id IS NOT NULL AND occurrence_date = $1`,
    [date],
  );
  const { rows: exceptions } = await db.query<{ rule: string }>(
    `SELECT data->>'repeat_rule_id' AS rule FROM sync_record
     WHERE tbl = 'repeat_exception' AND deleted_at IS NULL AND data->>'occurrence_date' = $1`,
    [date],
  );
  const taken = new Set([...copies.map((c) => c.repeat_rule_id), ...exceptions.map((e) => e.rule)]);
  return rules.filter((r) => !taken.has(r.id));
}

/** A rule shown as a line on a day it falls on (not stored: the phone makes the real line). */
export function virtualTask(r: ServerRule, date: string): TaskRow {
  return {
    id: `rule:${r.id}:${date}`,
    created_at: '',
    updated_at: '',
    text: r.text,
    list: 'day',
    date,
    position: 0,
    is_highlight: 0,
    done: 0,
    done_at: null,
    came_from_date: null,
    habit_id: null,
    choice_text: null,
    skipped: 0,
    repeat_rule_id: r.id,
    occurrence_date: date,
    project_step_id: null,
    deleted_at: null,
    source: r.source,
  };
}

export type AddRepeatResult =
  | { ok: true; created: true; rule: ServerRule }
  | { ok: false; error: string }
  | { ok: true; created: false; reason: 'rule'; rule: ServerRule }
  | { ok: true; created: false; reason: 'task'; task: TaskRow };

/**
 * add_task with repeat: one rule, stored once as the phone's repeat_rule row (source claude).
 * `date` is the first time (today or later, within a year); it then repeats every week, month or
 * year with no end. The server never makes the day lines: the phone does, on each day.
 * Not added when a running repeating task has the same text, or when the same open task already
 * waits on that first day or in Next.
 */
export async function addClaudeRepeatingTask(
  db: Db,
  text: unknown,
  date: unknown,
  repeat: ClaudeRepeat,
  today: string,
  now = new Date(),
): Promise<AddRepeatResult> {
  if (date === undefined || date === null || date === '') {
    return { ok: false, error: 'A repeating task needs a date: the first day it is due (YYYY-MM-DD, within a year from today).' };
  }
  const plan = planAddTask(text, date, today);
  if (!plan.ok) return plan;
  const sameRule = (await activeRules(db, today)).find((r) => sameText(r.text, plan.text));
  if (sameRule) return { ok: true, created: false, reason: 'rule', rule: sameRule };
  for (const here of [await listDay(db, plan.date!), await listNext(db)]) {
    if (isDuplicate(plan.text, here)) {
      const same = here.find((t) => t.text.trim().toLowerCase() === plan.text.toLowerCase())!;
      return { ok: true, created: false, reason: 'task', task: same };
    }
  }
  const id = randomUUID();
  const iso = now.toISOString();
  const data = claudeRuleRecord(id, plan.text, plan.date!, repeat, iso);
  await db.query(
    `INSERT INTO sync_record (tbl, id, updated_at, data, deleted_at, rev) VALUES ('repeat_rule', $1, $2, $3, NULL, nextval('task_rev'))`,
    [id, iso, JSON.stringify(data)],
  );
  return { ok: true, created: true, rule: ruleFromRecord(id, data)! };
}

// ---------- projects (front and back burner; stored as the phone's project rows) ----------

const recordData = (d: unknown) => ((typeof d === 'string' ? JSON.parse(d) : d) ?? {}) as Record<string, unknown>;

function projectFrom(id: string, d: Record<string, unknown>): ProjectRecord | null {
  if (typeof d.name !== 'string') return null;
  const status = d.status === 'active' || d.status === 'parked' || d.status === 'done' ? d.status : null;
  if (!status) return null;
  return {
    id,
    created_at: String(d.created_at ?? ''),
    updated_at: String(d.updated_at ?? ''),
    name: d.name,
    by_when: typeof d.by_when === 'string' ? d.by_when : null,
    status,
    source: d.source === 'claude' ? 'claude' : 'owner',
  };
}

/** Every project the server holds (not deleted), in no particular order. */
export async function listProjectRecords(db: Db): Promise<ProjectRecord[]> {
  const { rows } = await db.query<{ id: string; data: unknown }>(`SELECT id, data FROM sync_record WHERE tbl = 'project' AND deleted_at IS NULL`);
  return rows.map((r) => projectFrom(r.id, recordData(r.data))).filter((p): p is ProjectRecord => !!p);
}

/** The to-dos of these projects, in the owner's order. */
export async function stepsOf(db: Db, projectIds: string[]): Promise<StepRecord[]> {
  if (!projectIds.length) return [];
  const { rows } = await db.query<{ id: string; data: unknown }>(
    `SELECT id, data FROM sync_record WHERE tbl = 'project_step' AND deleted_at IS NULL AND data->>'project_id' = ANY($1::text[])`,
    [projectIds],
  );
  return rows
    .map((r) => {
      const d = recordData(r.data);
      return {
        id: r.id,
        project_id: String(d.project_id),
        position: Number(d.position ?? 0),
        text: String(d.text ?? ''),
        done: Number(d.done ?? 0) ? 1 : 0,
        planned_date: typeof d.planned_date === 'string' ? d.planned_date : null,
      };
    })
    .sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));
}

export type Burners = { front: (ProjectRecord & { todos: StepRecord[] })[]; back: ProjectRecord[] };

/** list_projects: the front burner (normally one) with its to-dos, and the back-burner titles. */
export async function listBurners(db: Db): Promise<Burners> {
  const { front, back } = splitBurners(await listProjectRecords(db));
  const steps = await stepsOf(db, front.map((p) => p.id));
  return { front: front.map((p) => ({ ...p, todos: steps.filter((s) => s.project_id === p.id) })), back };
}

export type AddProjectResult = { ok: true; created: boolean; project: ProjectRecord } | { ok: false; error: string };

/**
 * add_project: a title on the back burner, nothing else (no to-dos, no date, never the front).
 * Written as the phone's own project row so the phone applies it on its next sync. Not added
 * when a project on either burner already has this title (case ignored).
 */
export async function addClaudeProject(db: Db, name: unknown, now = new Date()): Promise<AddProjectResult> {
  const plan = planAddProject(name);
  if (!plan.ok) return plan;
  const same = sameProject(plan.name, await listProjectRecords(db));
  if (same) return { ok: true, created: false, project: same };
  const id = randomUUID();
  const iso = now.toISOString();
  const data = claudeProjectRecord(id, plan.name, iso);
  await db.query(
    `INSERT INTO sync_record (tbl, id, updated_at, data, deleted_at, rev) VALUES ('project', $1, $2, $3, NULL, nextval('task_rev'))`,
    [id, iso, JSON.stringify(data)],
  );
  return { ok: true, created: true, project: data };
}

// ---------- the owner's time zone ----------

/** Remember the time zone a phone or the website sent with a sync. Anything not a real zone is ignored. */
export async function rememberTimeZone(db: Db, platform: unknown, tz: unknown): Promise<void> {
  const clean = cleanTimeZone(tz);
  if (!clean) return;
  await db.query(
    `INSERT INTO client_time_zone (platform, tz, seen_at) VALUES ($1, $2, now())
     ON CONFLICT (platform) DO UPDATE SET tz = excluded.tz, seen_at = excluded.seen_at`,
    [clientKind(platform), clean],
  );
}

/** The zone for "today" and the one-year limit: the phone's latest, else the website's, else the fallback. */
export async function ownerTimeZone(db: Db, fallback: string): Promise<string> {
  const { rows } = await db.query<SeenTimeZone>('SELECT platform, tz, seen_at FROM client_time_zone');
  return pickTimeZone(rows, fallback);
}
