// The database: Postgres on Render, PGlite in tests. Both satisfy this small interface.
import pg from 'pg';

export type Db = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
};

export function pgDb(url: string): Db {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  return {
    async query<T>(sql: string, params?: unknown[]) {
      const r = await pool.query(sql, params as unknown[]);
      return { rows: r.rows as T[] };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
  };
}

/**
 * Schema. `task` mirrors the phone's SQLite task table (booleans as 0 / 1, dates as
 * "YYYY-MM-DD", timestamps as ISO text) plus:
 *  - source: 'owner' or 'claude', set when the task is first stored, never changed;
 *  - rev: a number that goes up on every change, so the phone can ask "what changed since N".
 * birthday and good_to_know mirror the phone's tables the same way.
 */
export const SCHEMA = `
CREATE SEQUENCE IF NOT EXISTS task_rev;

CREATE TABLE IF NOT EXISTS task (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  text TEXT NOT NULL,
  list TEXT NOT NULL DEFAULT 'day',
  date TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  is_highlight INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  came_from_date TEXT,
  habit_id TEXT,
  choice_text TEXT,
  skipped INTEGER NOT NULL DEFAULT 0,
  repeat_rule_id TEXT,
  occurrence_date TEXT,
  project_step_id TEXT,
  deleted_at TEXT,
  source TEXT NOT NULL DEFAULT 'owner',
  rev BIGINT NOT NULL DEFAULT nextval('task_rev')
);
CREATE INDEX IF NOT EXISTS task_rev_idx ON task(rev);
CREATE INDEX IF NOT EXISTS task_day_idx ON task(list, date);

-- Birthdays and "Good to know" notes (synced like tasks, same rev sequence, so one cursor
-- covers all three). deleted_at marks a deletion, so the phone can follow it.
CREATE TABLE IF NOT EXISTS birthday (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  name TEXT NOT NULL,
  day INTEGER NOT NULL,
  month INTEGER NOT NULL,
  birth_year INTEGER,
  deleted_at TEXT,
  source TEXT NOT NULL DEFAULT 'owner',
  rev BIGINT NOT NULL DEFAULT nextval('task_rev')
);
CREATE INDEX IF NOT EXISTS birthday_rev_idx ON birthday(rev);

CREATE TABLE IF NOT EXISTS good_to_know (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  text TEXT NOT NULL,
  from_date TEXT NOT NULL,
  until_date TEXT NOT NULL,
  repeats_yearly INTEGER NOT NULL DEFAULT 0,
  hidden_on TEXT,
  deleted_at TEXT,
  source TEXT NOT NULL DEFAULT 'owner',
  rev BIGINT NOT NULL DEFAULT nextval('task_rev')
);
CREATE INDEX IF NOT EXISTS good_to_know_rev_idx ON good_to_know(rev);

-- Everything else on the phone (resolutions, habits, projects, settings, reviews…): the phone's
-- row as JSON, keyed by its table and id, same rev sequence, so one cursor covers it all.
CREATE TABLE IF NOT EXISTS sync_record (
  tbl TEXT NOT NULL,
  id TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  data JSONB NOT NULL,
  deleted_at TEXT,
  rev BIGINT NOT NULL DEFAULT nextval('task_rev'),
  PRIMARY KEY (tbl, id)
);
CREATE INDEX IF NOT EXISTS sync_record_rev_idx ON sync_record(rev);

CREATE TABLE IF NOT EXISTS server_secret (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_client (
  client_id TEXT PRIMARY KEY,
  client_name TEXT NOT NULL,
  redirect_uris TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auth_request (
  id TEXT PRIMARY KEY,
  params TEXT NOT NULL,
  owner_ok BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_code (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  resource TEXT NOT NULL,
  scope TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS oauth_token (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  client_id TEXT NOT NULL,
  resource TEXT NOT NULL,
  scope TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  replaced_at TIMESTAMPTZ,
  revoked BOOLEAN NOT NULL DEFAULT false
);
-- 12 Dec 2026: which refresh token replaced this one (a lost answer can then be retried).
ALTER TABLE oauth_token ADD COLUMN IF NOT EXISTS replaced_by TEXT;

-- 12 Dec 2026: the owner's time zone as each kind of device last sent it with a sync
-- ('phone' or 'web'), so "today" on the server follows the phone (see ownerTimeZone).
CREATE TABLE IF NOT EXISTS client_time_zone (
  platform TEXT PRIMARY KEY,
  tz TEXT NOT NULL,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

export async function migrate(db: Db) {
  await db.exec(SCHEMA);
}
