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

/**
 * Task columns that stay on this phone (Okido's data, migration 8): never sent to the server.
 * Server rows are written with SYNC_COLUMNS only, so these keep their local values.
 */
export const LOCAL_ONLY_TASK_COLUMNS = ['someday_since', 'tomorrow_moves'] as const;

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
  /** Keep links to rows this phone does not have yet (full sync: they arrive in the same sync). */
  keepLinks?: boolean;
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
    // With keepLinks the links stay as they are: the habit, rule or step they point to comes
    // in the same sync (possibly a later page); links still unknown at the end are cleared then.
    const keep = local.keepLinks === true;
    const row: SyncRow = {
      ...raw,
      source: raw.source === 'claude' ? 'claude' : 'owner',
      habit_id: raw.habit_id && (keep || local.habitIds.has(raw.habit_id)) ? raw.habit_id : null,
      repeat_rule_id: raw.repeat_rule_id && (keep || local.ruleIds.has(raw.repeat_rule_id)) ? raw.repeat_rule_id : null,
      project_step_id: raw.project_step_id && (keep || local.stepIds.has(raw.project_step_id)) ? raw.project_step_id : null,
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

// ---------- birthdays and "Good to know" notes ----------

/** A birthday as it travels between phone and server. */
export type BirthdaySyncRow = {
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

/** A "Good to know" note as it travels between phone and server. */
export type NoteSyncRow = {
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

/** The phone's columns (the phone has no deleted_at: a deletion removes the row). */
export const BIRTHDAY_SYNC_COLUMNS = ['id', 'created_at', 'updated_at', 'name', 'day', 'month', 'birth_year', 'source'] as const;
export const NOTE_SYNC_COLUMNS = [
  'id', 'created_at', 'updated_at', 'text', 'from_date', 'until_date', 'repeats_yearly', 'hidden_on', 'source',
] as const;

/**
 * Everything else on the phone that syncs (migration 9), each a table of the same name. In this
 * order a row comes after the rows it points to (resolution before habit, and so on).
 * Not synced: opened_day, app_meta and sync_state (this phone's own bookkeeping).
 */
export const RECORD_KINDS = [
  'resolution', 'habit', 'habit_change', 'repeat_rule', 'repeat_exception', 'project', 'project_step',
  'reminder', 'review_settings', 'weekly_review', 'review_bar', 'milestone', 'birthday_dismissal',
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];
export const isRecordKind = (k: unknown): k is RecordKind => (RECORD_KINDS as readonly unknown[]).includes(k);

/** A record row from the server: the phone's columns plus its table and deleted_at. */
export type RecordSyncRow = Record<string, string | number | null> & {
  table: string;
  id: string;
  updated_at: string;
  deleted_at: string | null;
};

/** Server records sorted so a row comes after the rows it points to (stable within a kind). */
export function sortRecords(rows: RecordSyncRow[]): RecordSyncRow[] {
  const rank = (t: string) => {
    const i = (RECORD_KINDS as readonly string[]).indexOf(t);
    return i < 0 ? RECORD_KINDS.length : i;
  };
  return rows.map((r, i) => ({ r, i })).sort((a, b) => rank(a.r.table) - rank(b.r.table) || a.i - b.i).map((x) => x.r);
}

/** Which table a change in the outbox belongs to. */
export type OutboxKind = 'task' | 'birthday' | 'good_to_know' | RecordKind;

export type RowAction<R> = { kind: 'insert'; row: R } | { kind: 'update'; row: R } | { kind: 'delete'; id: string };

/**
 * Birthdays and notes from the server, like tasks: a row with a change still waiting to be sent
 * is left alone; a known row is replaced when the server's copy is at least as new; an unknown
 * row is added unless it was deleted; a deletion removes the row here.
 */
export function planApplySimple<R extends { id: string; updated_at: string; deleted_at: string | null; source?: string | number | null }>(
  rows: R[],
  local: Pick<LocalView, 'updatedAt' | 'pending'>,
): RowAction<R>[] {
  const out: RowAction<R>[] = [];
  for (const raw of rows) {
    if (local.pending.has(raw.id)) continue;
    const row = { ...raw, source: raw.source === 'claude' ? 'claude' : 'owner' };
    const mine = local.updatedAt(row.id);
    if (row.deleted_at) {
      if (mine !== undefined && row.updated_at >= mine) out.push({ kind: 'delete', id: row.id });
    } else if (mine === undefined) {
      out.push({ kind: 'insert', row });
    } else if (row.updated_at >= mine) {
      out.push({ kind: 'update', row });
    }
  }
  return out;
}

/** A change for the server: the phone's row with its table (and deleted_at: null), or a deletion. */
export function outgoingChange(
  kind: OutboxKind,
  id: string,
  row: Record<string, unknown> | null,
  now: string,
): Record<string, unknown> {
  if (!row) return { table: kind, id, updated_at: now, gone: true };
  if (kind === 'task') {
    const sent: Record<string, unknown> = { ...row, table: 'task' };
    for (const c of LOCAL_ONLY_TASK_COLUMNS) delete sent[c];
    return sent;
  }
  // A repeat rule carries its source (migration 10: a rule Claude added stays "from Claude");
  // the server decides it anyway, so a phone can never make a rule look like Claude's.
  if (kind === 'repeat_rule') return { ...row, table: kind, deleted_at: null };
  const { source: _source, ...rest } = row;
  return { ...rest, table: kind, deleted_at: null };
}
