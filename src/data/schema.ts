// SQLite schema, from docs/03-data-model.md. Every row has id, created_at, updated_at
// so sync can be added later. Lists (weekdays, choices) are stored as JSON text.
// Booleans are 0 / 1. Dates are "YYYY-MM-DD" (local), timestamps ISO strings.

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

/** Ordered migrations; index + 1 is the user_version after running it. */
export const MIGRATIONS = [MIGRATION_1];
