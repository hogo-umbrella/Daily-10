// Domain types shared by the pure rules (src/lib) and the data layer (src/data).
// Field names follow docs/03-data-model.md.

export type RhythmType = 'daily' | 'times_per_week' | 'set_days';

export type HabitChoice = { text: string; time?: string | null };

export type Habit = {
  id: string;
  resolution_id: string;
  card_text: string;
  rhythm_type: RhythmType;
  times_per_week: number | null;
  /** ISO weekdays, 1 = Monday … 7 = Sunday (for set_days). */
  weekdays: number[];
  needs_choice: boolean;
  choices: HabitChoice[];
  status: 'active' | 'paused';
  /** Date key from which the habit counts. */
  valid_from: string;
  position: number;
};

export type TaskList = 'day' | 'next' | 'someday';

export type Task = {
  id: string;
  text: string;
  list: TaskList;
  date: string | null;
  position: number;
  is_highlight: boolean;
  done: boolean;
  done_at: string | null;
  came_from_date: string | null;
  habit_id: string | null;
  choice_text: string | null;
  skipped: boolean;
  repeat_rule_id: string | null;
  occurrence_date: string | null;
  project_step_id: string | null;
  deleted_at: string | null;
  /** Who added the task: the owner (default) or Claude (shows a small "from Claude"). */
  source?: 'owner' | 'claude';
  /** Phone only (Okido 14): when the task went into Someday; null when it is not there. */
  someday_since?: string | null;
  /** Phone only (Okido 15): how many times the task was moved to tomorrow. */
  tomorrow_moves?: number;
};

export type RepeatUnit = 'day' | 'week' | 'month' | 'year';

/** The bit of a repeat rule the midnight rule needs. */
export type RepeatRuleShape = {
  interval: number;
  unit: RepeatUnit;
  weekdays: number[];
};
