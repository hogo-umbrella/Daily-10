// SQLite schema, from docs/03-data-model.md. Every row has id, created_at, updated_at
// so sync can be added later. Lists (weekdays, choices) are stored as JSON text.
// Booleans are 0 / 1. Dates are "YYYY-MM-DD" (local), timestamps ISO strings.
import { BURNER_MOVE_CUTOFF } from '../lib/burners';

const COMMON = `id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL`;

/** Migration 1: all tables (later phases fill the ones Today does not use yet). */
export const MIGRATION_1 = `
CREATE TABLE IF NOT EXISTS resolution (
  ${COMMON},
  name TEXT NOT NULL,
  year INTEGER NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  paused_at TEXT,
  set_aside_at TEXT
);

CREATE TABLE IF NOT EXISTS habit (
  ${COMMON},
  resolution_id TEXT NOT NULL REFERENCES resolution(id) ON DELETE CASCADE,
  card_text TEXT NOT NULL,
  rhythm_type TEXT NOT NULL DEFAULT 'daily',
  times_per_week INTEGER,
  weekdays TEXT NOT NULL DEFAULT '[]',
  needs_choice INTEGER NOT NULL DEFAULT 0,
  choices TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  valid_from TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS habit_change (
  ${COMMON},
  habit_id TEXT NOT NULL REFERENCES habit(id) ON DELETE CASCADE,
  changed_at TEXT NOT NULL,
  before TEXT,
  after TEXT
);

CREATE TABLE IF NOT EXISTS repeat_rule (
  ${COMMON},
  text TEXT NOT NULL,
  start_date TEXT NOT NULL,
  interval INTEGER NOT NULL DEFAULT 1,
  unit TEXT NOT NULL,
  weekdays TEXT NOT NULL DEFAULT '[]',
  month_mode TEXT,
  day_of_month INTEGER,
  nth INTEGER,
  weekday INTEGER,
  month INTEGER,
  ends_type TEXT NOT NULL DEFAULT 'never',
  end_date TEXT,
  count INTEGER,
  ended_on TEXT
);

CREATE TABLE IF NOT EXISTS repeat_exception (
  ${COMMON},
  repeat_rule_id TEXT NOT NULL REFERENCES repeat_rule(id) ON DELETE CASCADE,
  occurrence_date TEXT NOT NULL,
  kind TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project (
  ${COMMON},
  name TEXT NOT NULL,
  by_when TEXT,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS project_step (
  ${COMMON},
  project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  planned_date TEXT
);

CREATE TABLE IF NOT EXISTS task (
  ${COMMON},
  text TEXT NOT NULL,
  list TEXT NOT NULL DEFAULT 'day',
  date TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  is_highlight INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  came_from_date TEXT,
  habit_id TEXT REFERENCES habit(id) ON DELETE CASCADE,
  choice_text TEXT,
  skipped INTEGER NOT NULL DEFAULT 0,
  repeat_rule_id TEXT REFERENCES repeat_rule(id) ON DELETE SET NULL,
  occurrence_date TEXT,
  project_step_id TEXT REFERENCES project_step(id) ON DELETE SET NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS task_day ON task(list, date);
CREATE INDEX IF NOT EXISTS task_habit ON task(habit_id, date);

CREATE TABLE IF NOT EXISTS birthday (
  ${COMMON},
  name TEXT NOT NULL,
  day INTEGER NOT NULL,
  month INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reminder (
  ${COMMON},
  kind TEXT NOT NULL,
  time TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS review_settings (
  ${COMMON},
  remind_me INTEGER NOT NULL DEFAULT 1,
  weekday INTEGER NOT NULL DEFAULT 7,
  time TEXT NOT NULL DEFAULT '10:00'
);

CREATE TABLE IF NOT EXISTS weekly_review (
  ${COMMON},
  week_start TEXT NOT NULL,
  completed_at TEXT,
  week_score REAL
);

CREATE TABLE IF NOT EXISTS review_bar (
  ${COMMON},
  week_start TEXT NOT NULL,
  shown_at TEXT,
  dismissed_at TEXT
);

CREATE TABLE IF NOT EXISTS milestone (
  ${COMMON},
  resolution_id TEXT NOT NULL REFERENCES resolution(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  value INTEGER,
  reached_at TEXT NOT NULL,
  seen_at TEXT
);

-- App bookkeeping (not in the data model): small settings such as onboarding_seen,
-- and which days have had their habit lines created.
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT
);
CREATE TABLE IF NOT EXISTS opened_day (
  date TEXT PRIMARY KEY NOT NULL,
  opened_at TEXT NOT NULL
);
`;

/**
 * Migration 2: sync with the Daily 10 server (Claude integration, docs/08-claude-integration.md).
 * - task.source: 'owner' or 'claude' (a task Claude added shows "from Claude").
 * - sync_state: signed-in state and the server cursor (kept apart from app_meta, so
 *   "Delete everything" still reaches the server as deletions).
 * - sync_outbox: which tasks changed since the last sync. Triggers fill it on every insert,
 *   update and delete, but only while signed in and not while server changes are applied.
 */
const SYNC_WHEN = `(SELECT value FROM sync_state WHERE key = 'on') = '1'
  AND (SELECT value FROM sync_state WHERE key = 'applying') IS NULL`;
export const MIGRATION_2 = `
ALTER TABLE task ADD COLUMN source TEXT NOT NULL DEFAULT 'owner';
CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT
);
CREATE TABLE IF NOT EXISTS sync_outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL UNIQUE,
  gone INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER IF NOT EXISTS task_sync_insert AFTER INSERT ON task WHEN ${SYNC_WHEN}
BEGIN INSERT OR REPLACE INTO sync_outbox (task_id, gone) VALUES (NEW.id, 0); END;
CREATE TRIGGER IF NOT EXISTS task_sync_update AFTER UPDATE ON task WHEN ${SYNC_WHEN}
BEGIN INSERT OR REPLACE INTO sync_outbox (task_id, gone) VALUES (NEW.id, 0); END;
CREATE TRIGGER IF NOT EXISTS task_sync_delete AFTER DELETE ON task WHEN ${SYNC_WHEN}
BEGIN INSERT OR REPLACE INTO sync_outbox (task_id, gone) VALUES (OLD.id, 1); END;
`;

/**
 * Migration 3 (owner change, 5 Dec 2026): a birthday box can be closed ("taken care of") for
 * one day. One row per birthday per date; the birthday itself stays and shows again next year.
 */
export const MIGRATION_3 = `
CREATE TABLE IF NOT EXISTS birthday_dismissal (
  ${COMMON},
  birthday_id TEXT NOT NULL REFERENCES birthday(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  UNIQUE (birthday_id, date)
);
`;

/**
 * Migration 4 (owner change, 5 Dec 2026): start completely empty. The development sample data
 * (and everything else the owner had) is wiped once, so the app opens at Welcome again.
 * user_version is the "already done" flag: a migration runs only once per phone.
 * Sign-in and sync bookkeeping (sync_state, sync_outbox) is left alone.
 */
export const MIGRATION_4 = `
DELETE FROM birthday_dismissal;
DELETE FROM milestone;
DELETE FROM review_bar;
DELETE FROM weekly_review;
DELETE FROM review_settings;
DELETE FROM reminder;
DELETE FROM birthday;
DELETE FROM task;
DELETE FROM project_step;
DELETE FROM project;
DELETE FROM repeat_exception;
DELETE FROM repeat_rule;
DELETE FROM habit_change;
DELETE FROM habit;
DELETE FROM resolution;
DELETE FROM opened_day;
DELETE FROM app_meta;
`;

/**
 * Migration 5 (feedback round 1, item 4): one remembered order for recurring lines (habit lines
 * and repeating tasks) at the top of a day. NULL = not set yet (the old order, new ones last).
 */
export const MIGRATION_5 = `
ALTER TABLE habit ADD COLUMN card_order INTEGER;
ALTER TABLE repeat_rule ADD COLUMN card_order INTEGER;
`;

/**
 * Migration 6 (feedback round 1, item 6): "Good to know" notes, stored on the phone like
 * birthdays. hidden_on: the one day × / "Hide for today" hid it.
 */
export const MIGRATION_6 = `
CREATE TABLE IF NOT EXISTS good_to_know (
  ${COMMON},
  text TEXT NOT NULL,
  from_date TEXT NOT NULL,
  until_date TEXT NOT NULL,
  repeats_yearly INTEGER NOT NULL DEFAULT 0,
  hidden_on TEXT
);
`;

/**
 * Migration 7 (Claude adds birthdays and good-to-knows, 11 Dec 2026): birthdays and "Good to
 * know" notes sync with the server like tasks.
 * - birthday.birth_year (optional, for the age) and source on both ('owner' or 'claude');
 * - sync_outbox gets a kind ('task', 'birthday', 'good_to_know'): it is rebuilt, the waiting
 *   task changes are kept, and the task triggers are made again for the new shape;
 * - when already signed in: send every birthday and note up once, and pull everything again
 *   (cursor 0), so birthdays and notes already on the server come down.
 * birthday_dismissal stays on the phone only.
 */
const OUTBOX_TRIGGERS = (table: string, kind: string) => `
CREATE TRIGGER IF NOT EXISTS ${table}_sync_insert AFTER INSERT ON ${table} WHEN ${SYNC_WHEN}
BEGIN INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) VALUES ('${kind}', NEW.id, 0); END;
CREATE TRIGGER IF NOT EXISTS ${table}_sync_update AFTER UPDATE ON ${table} WHEN ${SYNC_WHEN}
BEGIN INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) VALUES ('${kind}', NEW.id, 0); END;
CREATE TRIGGER IF NOT EXISTS ${table}_sync_delete AFTER DELETE ON ${table} WHEN ${SYNC_WHEN}
BEGIN INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) VALUES ('${kind}', OLD.id, 1); END;
`;
const SIGNED_IN = `(SELECT value FROM sync_state WHERE key = 'on') = '1'`;
export const MIGRATION_7 = `
ALTER TABLE birthday ADD COLUMN birth_year INTEGER;
ALTER TABLE birthday ADD COLUMN source TEXT NOT NULL DEFAULT 'owner';
ALTER TABLE good_to_know ADD COLUMN source TEXT NOT NULL DEFAULT 'owner';
DROP TRIGGER IF EXISTS task_sync_insert;
DROP TRIGGER IF EXISTS task_sync_update;
DROP TRIGGER IF EXISTS task_sync_delete;
CREATE TABLE sync_outbox_new (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'task',
  row_id TEXT NOT NULL,
  gone INTEGER NOT NULL DEFAULT 0,
  UNIQUE (kind, row_id)
);
INSERT INTO sync_outbox_new (seq, kind, row_id, gone) SELECT seq, 'task', task_id, gone FROM sync_outbox;
DROP TABLE sync_outbox;
ALTER TABLE sync_outbox_new RENAME TO sync_outbox;
${OUTBOX_TRIGGERS('task', 'task')}
${OUTBOX_TRIGGERS('birthday', 'birthday')}
${OUTBOX_TRIGGERS('good_to_know', 'good_to_know')}
INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) SELECT 'birthday', id, 0 FROM birthday WHERE ${SIGNED_IN};
INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) SELECT 'good_to_know', id, 0 FROM good_to_know WHERE ${SIGNED_IN};
UPDATE sync_state SET value = '0' WHERE key = 'cursor';
`;

/**
 * Migration 8 (Okido, 12 Dec 2026): data for Okido's lines 13, 14 and 15, kept on this phone only
 * (never sent to the server: see LOCAL_ONLY_TASK_COLUMNS in lib/sync). Adds columns, wipes nothing.
 * - project_step.done_at: when the step was ticked (cleared when unticked). Item 13.
 * - task.someday_since: when the task went into Someday (cleared when it leaves). Item 14.
 * - task.tomorrow_moves: how many times the task was moved to tomorrow. Item 15.
 * Triggers keep done_at and someday_since right on every path (sheet, swipes, Undo, sync).
 * Steps already done and tasks already in Someday start from their last change (updated_at).
 */
const NOW_ISO = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;
export const MIGRATION_8 = `
ALTER TABLE project_step ADD COLUMN done_at TEXT;
ALTER TABLE task ADD COLUMN someday_since TEXT;
ALTER TABLE task ADD COLUMN tomorrow_moves INTEGER NOT NULL DEFAULT 0;
UPDATE project_step SET done_at = updated_at WHERE done = 1 AND done_at IS NULL;
UPDATE task SET someday_since = updated_at WHERE list = 'someday' AND someday_since IS NULL;
CREATE TRIGGER IF NOT EXISTS step_done_at_insert AFTER INSERT ON project_step
WHEN NEW.done = 1 AND NEW.done_at IS NULL
BEGIN UPDATE project_step SET done_at = ${NOW_ISO} WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS step_done_at_update AFTER UPDATE OF done ON project_step
WHEN NEW.done IS NOT OLD.done
BEGIN UPDATE project_step SET done_at = CASE WHEN NEW.done = 1 THEN ${NOW_ISO} ELSE NULL END WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS task_someday_insert AFTER INSERT ON task
WHEN NEW.list = 'someday' AND NEW.someday_since IS NULL
BEGIN UPDATE task SET someday_since = ${NOW_ISO} WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS task_someday_update AFTER UPDATE OF list ON task
WHEN NEW.list IS NOT OLD.list AND (NEW.list = 'someday' OR OLD.list = 'someday')
BEGIN UPDATE task SET someday_since = CASE WHEN NEW.list = 'someday' THEN ${NOW_ISO} ELSE NULL END WHERE id = NEW.id; END;
`;

/**
 * Migration 9 (sync everything, 12 Dec 2026): besides tasks, birthdays and notes, every other
 * table that holds the owner's things syncs too, so a new install gets it all back after signing
 * in: resolutions, habits (and their changes), repeating tasks (and exceptions), projects and
 * steps, reminder and weekly-review settings, finished reviews, review bars, milestones and
 * closed birthday boxes (RECORD_KINDS in lib/sync). opened_day and app_meta stay on this phone.
 * - The settings rows get fixed ids ('reminder-morning', 'reminder-evening', 'review-settings'),
 *   so two phones (or a phone before and after a reinstall) share one row instead of two.
 * - Okido's done_at and someday_since triggers no longer fire while server rows are applied.
 * - When already signed in: send every such row up once and pull everything again (cursor 0).
 */
const RECORD_TABLES = [
  'resolution', 'habit', 'habit_change', 'repeat_rule', 'repeat_exception', 'project', 'project_step',
  'reminder', 'review_settings', 'weekly_review', 'review_bar', 'milestone', 'birthday_dismissal',
];
const NOT_APPLYING = `(SELECT value FROM sync_state WHERE key = 'applying') IS NULL`;
export const MIGRATION_9 = `
DELETE FROM reminder WHERE rowid NOT IN (SELECT MIN(rowid) FROM reminder GROUP BY kind);
UPDATE reminder SET id = 'reminder-' || kind;
DELETE FROM review_settings WHERE rowid NOT IN (SELECT MIN(rowid) FROM review_settings);
UPDATE review_settings SET id = 'review-settings';
DROP TRIGGER IF EXISTS step_done_at_insert;
DROP TRIGGER IF EXISTS step_done_at_update;
DROP TRIGGER IF EXISTS task_someday_insert;
DROP TRIGGER IF EXISTS task_someday_update;
CREATE TRIGGER step_done_at_insert AFTER INSERT ON project_step
WHEN NEW.done = 1 AND NEW.done_at IS NULL AND ${NOT_APPLYING}
BEGIN UPDATE project_step SET done_at = ${NOW_ISO} WHERE id = NEW.id; END;
CREATE TRIGGER step_done_at_update AFTER UPDATE OF done ON project_step
WHEN NEW.done IS NOT OLD.done AND ${NOT_APPLYING}
BEGIN UPDATE project_step SET done_at = CASE WHEN NEW.done = 1 THEN ${NOW_ISO} ELSE NULL END WHERE id = NEW.id; END;
CREATE TRIGGER task_someday_insert AFTER INSERT ON task
WHEN NEW.list = 'someday' AND NEW.someday_since IS NULL
BEGIN UPDATE task SET someday_since = ${NOW_ISO} WHERE id = NEW.id; END;
CREATE TRIGGER task_someday_update AFTER UPDATE OF list ON task
WHEN NEW.list IS NOT OLD.list AND (NEW.list = 'someday' OR OLD.list = 'someday')
BEGIN UPDATE task SET someday_since = CASE WHEN NEW.list = 'someday' THEN ${NOW_ISO} ELSE NULL END WHERE id = NEW.id; END;
${RECORD_TABLES.map((t) => OUTBOX_TRIGGERS(t, t)).join('\n')}
${RECORD_TABLES.map((t) => `INSERT OR REPLACE INTO sync_outbox (kind, row_id, gone) SELECT '${t}', id, 0 FROM ${t} WHERE ${SIGNED_IN};`).join('\n')}
UPDATE sync_state SET value = '0' WHERE key = 'cursor';
`;

/**
 * Migration 10 (repeating tasks from Claude, 12 Dec 2026): repeat_rule.source, 'owner' or
 * 'claude'. Every rule already here is the owner's. Copies of a rule Claude added are marked
 * "from Claude" like other tasks from Claude. Adds a column, changes nothing else.
 */
export const MIGRATION_10 = `
ALTER TABLE repeat_rule ADD COLUMN source TEXT NOT NULL DEFAULT 'owner';
`;

/**
 * Migration 11 (front and back burner, docs/11-burners.md): the one-time move. No new tables,
 * columns or status words: the front burner is 'active', the back burner 'parked'.
 * - Remembers that it ran, and how many projects were waiting then (app_meta 'burners_moved',
 *   this device only), for Okido's one-time line on Today and text on Later › Projects.
 * - Every project that was active and last changed before the cut-off goes to the back burner.
 *   Its to-dos, and tasks already on a day, are not touched.
 * - A moved row gets its own updated_at plus one millisecond, not "now": any other change made
 *   to the project (renamed, closed, brought to the front) on another device is newer and wins
 *   everywhere (last write wins), so a device with an old copy cannot undo it.
 *   Running it again changes nothing, and a second device gives the same row the same time.
 * The outbox triggers send the moved rows to the server like any edit.
 */
/**
 * The move itself (also run after every sync, src/data/sync.ts): a project row that arrives
 * later with an older change time (a browser signed in fresh, a project last edited before the
 * release) is moved the same way. Safe to run any number of times.
 */
export const BURNER_MOVE_SQL = `UPDATE project SET status = 'parked',
  updated_at = COALESCE(strftime('%Y-%m-%dT%H:%M:%fZ', updated_at, '+0.001 seconds'), '${BURNER_MOVE_CUTOFF}')
  WHERE status = 'active' AND updated_at < '${BURNER_MOVE_CUTOFF}';`;

export const MIGRATION_11 = `
INSERT OR REPLACE INTO app_meta (key, value)
  SELECT 'burners_moved', CAST(COUNT(*) AS TEXT) FROM project WHERE status <> 'done';
${BURNER_MOVE_SQL}
`;

/** Ordered migrations; index + 1 is the user_version after running it. */
export const MIGRATIONS = [
  MIGRATION_1, MIGRATION_2, MIGRATION_3, MIGRATION_4, MIGRATION_5, MIGRATION_6, MIGRATION_7, MIGRATION_8, MIGRATION_9,
  MIGRATION_10, MIGRATION_11,
];
