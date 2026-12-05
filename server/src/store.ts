// Task storage on the server: what Claude may read and add, and the phone's sync.
import { randomUUID } from 'node:crypto';
import type { Db } from './db.js';
import { isDuplicate, parseChange, planAddTask, TASK_COLUMNS, type TaskRow } from './rules.js';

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

export type AddResult = { ok: true; created: boolean; task: TaskRow } | { ok: false; error: string };

/** add_task: always source = claude; a day's card with a date, Next without. Never edits other tasks. */
export async function addClaudeTask(db: Db, text: unknown, date: unknown, today: string, now = new Date()): Promise<AddResult> {
  const plan = planAddTask(text, date, today);
  if (!plan.ok) return plan;
  const here = plan.list === 'day' ? await listDay(db, plan.date!) : await listNext(db);
  if (isDuplicate(plan.text, here)) {
    const same = here.find((t) => t.text.trim().toLowerCase() === plan.text.toLowerCase())!;
    return { ok: true, created: false, task: same };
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

const COLS = TASK_COLUMNS.join(', ');
const VALS = TASK_COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
const UPDATES = TASK_COLUMNS.filter((c) => c !== 'id' && c !== 'created_at')
  .map((c) => `${c} = EXCLUDED.${c}`)
  .join(', ');

/**
 * Store the phone's changes. Each row is written only if it is at least as new as the server's
 * copy (last write wins). A new row from the phone is the owner's; the source of an existing
 * row is never changed. A "gone" change (deleted for good on the phone) marks the row deleted.
 * Returns how many changes were accepted and how many were refused as malformed.
 */
export async function pushChanges(db: Db, changes: unknown[]): Promise<{ accepted: number; refused: number }> {
  let accepted = 0;
  let refused = 0;
  for (const raw of changes) {
    const c = parseChange(raw);
    if (!c) {
      refused++;
      continue;
    }
    if (c.kind === 'gone') {
      await db.query(
        `UPDATE task SET deleted_at = COALESCE(deleted_at, $2), updated_at = $2, rev = nextval('task_rev')
         WHERE id = $1 AND updated_at <= $2`,
        [c.id, c.updated_at],
      );
      accepted++;
      continue;
    }
    const values = TASK_COLUMNS.map((k) => c.row[k]);
    // source is left out of the insert (defaults to 'owner') and of the update (never changes).
    await db.query(
      `INSERT INTO task (${COLS}, rev) VALUES (${VALS}, nextval('task_rev'))
       ON CONFLICT (id) DO UPDATE SET ${UPDATES}, rev = nextval('task_rev')
       WHERE task.updated_at <= EXCLUDED.updated_at`,
      values,
    );
    accepted++;
  }
  return { accepted, refused };
}

export const PULL_LIMIT = 500;

/** Every row changed after `cursor`, oldest change first, and the new cursor. */
export async function pullSince(db: Db, cursor: number): Promise<{ rows: TaskRow[]; cursor: number; more: boolean }> {
  const { rows } = await db.query(`SELECT * FROM task WHERE rev > $1 ORDER BY rev LIMIT $2`, [cursor, PULL_LIMIT + 1]);
  const list = rows.map(fromDb);
  const more = list.length > PULL_LIMIT;
  const page = list.slice(0, PULL_LIMIT);
  const next = page.length ? page[page.length - 1].rev : cursor;
  return { rows: page.map(({ rev: _rev, ...r }) => r), cursor: next, more };
}
