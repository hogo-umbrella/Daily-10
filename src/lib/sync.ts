// Pure sync rules for the phone (local-first): which server rows to apply, and how.
// The data layer (src/data/sync.ts) reads the database, calls these, and writes the result.

/** A task row as it travels between phone and server (SQLite shape: booleans as 0 / 1). */
export type SyncRow = {
  id: string;
  created_at: string;
  updated_at: string;
  text: string;
  list: 'day' | 'next' | 'someday';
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

export const SYNC_COLUMNS = [
  'id', 'created_at', 'updated_at', 'text', 'list', 'date', 'position', 'is_highlight', 'done',
  'done_at', 'came_from_date', 'habit_id', 'choice_text', 'skipped', 'repeat_rule_id',
  'occurrence_date', 'project_step_id', 'deleted_at', 'source',
] as const;

export type ApplyAction = { kind: 'insert'; row: SyncRow } | { kind: 'update'; row: SyncRow };

export type LocalView = {
  /** updated_at of the local copy, or undefined when the phone does not have the task. */
  updatedAt: (id: string) => string | undefined;
  /** Tasks changed on the phone and not yet sent: the phone's version goes first. */
  pending: Set<string>;
  /** Rows a task may point to; a pointer to something this phone does not have is cleared. */
  habitIds: Set<string>;
  ruleIds: Set<string>;
  stepIds: Set<string>;
};

/**
 * Decide what to do with rows from the server:
 * - a task with a change still waiting to be sent is left alone (it is sent next time);
 * - a known task is updated when the server's copy is at least as new (last write wins);
 * - an unknown task is added, unless it was deleted;
 * - links to a habit, repeat rule or project step this phone does not have are cleared.
 */
export function planApply(rows: SyncRow[], local: LocalView): ApplyAction[] {
  const out: ApplyAction[] = [];
  for (const raw of rows) {
    if (local.pending.has(raw.id)) continue;
    const row: SyncRow = {
      ...raw,
      source: raw.source === 'claude' ? 'claude' : 'owner',
      habit_id: raw.habit_id && local.habitIds.has(raw.habit_id) ? raw.habit_id : null,
      repeat_rule_id: raw.repeat_rule_id && local.ruleIds.has(raw.repeat_rule_id) ? raw.repeat_rule_id : null,
      project_step_id: raw.project_step_id && local.stepIds.has(raw.project_step_id) ? raw.project_step_id : null,
    };
    const mine = local.updatedAt(row.id);
    if (mine === undefined) {
      if (!row.deleted_at) out.push({ kind: 'insert', row });
    } else if (row.updated_at >= mine) {
      out.push({ kind: 'update', row });
    }
  }
  return out;
}

/** Text for the note under Account and data. */
export function syncNote(lastSync: string | null, lastError: string | null, now: Date = new Date()): string {
  if (lastError) return lastError;
  if (!lastSync) return 'Not synced yet.';
  const t = new Date(lastSync);
  if (now.getTime() - t.getTime() < 60_000) return 'Synced just now.';
  const sameDay = t.toDateString() === now.toDateString();
  const hm = `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
  return sameDay ? `Synced at ${hm}.` : `Synced on ${t.getDate()} ${t.toLocaleString('en-GB', { month: 'long' })}, ${hm}.`;
}

/** base64 → base64url (no padding), for PKCE. */
export function toBase64Url(b64: string): string {
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
