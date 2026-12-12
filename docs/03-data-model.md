# Data model (starting point)

Local SQLite first. Every row has `id`, `created_at`, `updated_at` so sync can be added later.

- **resolution**: name, year, position, status (active / paused / not_this_year), paused_at, set_aside_at.
- **habit**: resolution_id, card_text, rhythm_type (daily / times_per_week / set_days), times_per_week, weekdays, needs_choice (bool), choices (list of text + optional usual time), status (active / paused), valid_from, position.
- **habit_change**: habit_id, changed_at, before, after (so progress stays honest after a change).
- **task**: text, list (day / next / someday), date (when list = day), position, is_highlight, done, done_at, came_from_date (for the "from Mon 15" label and the one-week bundle), habit_id (set for habit lines), choice_text (for "Padel 18:00"), skipped (habit "Not today"), repeat_rule_id, occurrence_date (which day of the rule this copy stands for), project_step_id, deleted_at (soft delete, for Undo). Phone only, never synced (migration 8, for Okido): someday_since (when it went into Someday; null elsewhere), tomorrow_moves (times moved to tomorrow, `recordMoveToTomorrow`).
- **repeat_rule**: text, start_date, interval (1 or more), unit (day / week / month / year), weekdays (for week: any of Mon to Sun), month_mode (day_of_month / nth_weekday / last_day), day_of_month (1 to 31), nth (1 to 4, or -1 for last), weekday, month (for year), ends_type (never / on_date / after_count), end_date, count, ended_on (set by "Stop repeating").
- **repeat_exception**: repeat_rule_id, occurrence_date, kind (deleted / moved). Stops a copy that was deleted or moved from being created again.
- **project**: name, by_when, status (active / parked / done). Max 3 active.
- **project_step**: project_id, position (no limit on the number of steps, owner 12 Dec 2026), text, done, planned_date, done_at (when ticked, null when open; phone only, migration 8). done_at and task.someday_since are kept right by database triggers on every path (sheet, swipe, Undo, sync); at the migration, steps already done and tasks already in Someday got their updated_at.
- **birthday**: name, day, month, birth_year (optional, for the age; 11 Dec 2026), source (owner / claude).
- **birthday_dismissal**: birthday_id, date. The birthday box was closed ("×") on that date only (owner change, 5 Dec 2026).
- **reminder**: kind (morning / evening), time, enabled.
- **review_settings**: remind_me (bool), weekday (default Sunday), time (default 10:00).
- **weekly_review**: week_start (Monday), completed_at (null = not reviewed), week_score (habit lines done ÷ planned for that week, stored when completed).
- **review_bar**: week_start, shown_at, dismissed_at (swiped away or auto-removed two days after shown_at).
- **milestone**: resolution_id, kind (level / best_run / first_full_week), value, reached_at, seen_at (shown once).

Not stored, always computed from tasks: strength, level, on-schedule scores, rings, runs, counts. See `docs/06-progress.md`.

## What is kept on the server (sync, migration 9)

Signed in, everything that is the owner's goes to the server and comes back on a new install:
tasks, birthdays and good-to-knows (their own server tables, which Claude reads and adds to), and
every other table as the phone's row (server table `sync_record`, keyed by table and id):
resolution, habit, habit_change, repeat_rule, repeat_exception, project, project_step (done_at
included), reminder, review_settings, weekly_review, review_bar, milestone, birthday_dismissal.
Last write wins by updated_at; a deletion on the phone becomes deleted_at on the server.
Stays on the phone: opened_day, app_meta (onboarding and the like), sync_state, and the task
columns someday_since and tomorrow_moves. The settings rows have fixed ids (`reminder-morning`,
`reminder-evening`, `review-settings`) and defaults dated 1970, so after a reinstall the saved
settings from the server replace the defaults.

## How repeating tasks are stored
- The rule is the source. A copy (a `task` row with `repeat_rule_id` and `occurrence_date`) is created when a day is first opened or reached, if the rule gives that day and no copy or exception exists for it. Never create copies far ahead.
- Done, Move, highlight and "Only today's" delete change the copy only (a delete or move also writes a `repeat_exception`).
- Rename or a changed Repeat "from this day on": end the old rule the day before (`ended_on`) and create a new rule starting on this day; link today's copy to the new rule.
- The ready choices in the Repeat sheet are just pre-filled rules (for example "Every month on the first Thursday" = unit month, month_mode nth_weekday, nth 1, weekday Thu).
- The fields map one-to-one to the iCalendar RRULE standard (FREQ, INTERVAL, BYDAY, BYMONTHDAY, BYSETPOS, UNTIL, COUNT), so a standard library can do the date maths. Exception to the standard, on purpose: a missing date (the 31st) falls on the month's last day instead of being skipped.

## What happens at midnight (run when the app next opens, for every day passed)
1. Ordinary open tasks on that day: list becomes next, came_from_date = that day.
2. Open copies of repeating tasks: unit day (or the weekday choice) are dropped; others go to Next as in 1.
3. Open habit lines: stay on that day as not done.
4. Create the new day's habit lines and repeat copies.

## Rules to test
At most one highlight per day. Only the first open step of a project can be put on a day. Tasks on Next with came_from_date more than 7 days ago are in the bundle. Every repeat choice gives the right dates for two years, including the 29th to 31st, leap years, "last Friday", and the three ways of ending. Undo restores exactly the previous state. Progress: strength formula, levels, on-schedule colours at the start of a period (green), week squares, current and best run, tree-ring week assignment.

- **good_to_know** (feedback round 1, item 6): text, from_date, until_date, repeats_yearly, hidden_on (the one day × / Hide for today hid it), source (owner / claude; 11 Dec 2026). Shown on day D when from_date ≤ D ≤ until_date (a yearly one also in the same range in later years) and hidden_on ≠ D. Yearly ones move on a year once until_date has passed. Separate from reminders.
