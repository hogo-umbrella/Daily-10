// Development helpers (never used in a release build):
// - sample data for the Later tab (Next, Someday, project steps), added once;
// - "a day passes": every stored date moves back n days, then the midnight rule runs.
//   This tests midnight without touching the phone's clock.
import { ruleForUnit, type RepeatPattern } from '@/lib/repeat';
import type { RepeatUnit } from '@/lib/types';
import { addDays, weekStart } from '@/lib/dates';
import { getDb, newId, nowIso } from './db';
import { addRepeatingTask, ensureSettings } from './menuRepo';
import { addListTask, getMeta, runMidnight, setMeta } from './repo';
import { sampleHistory, SAMPLE_WEEK_COUNT } from './sampleProgress';
import { seedIfEmpty } from './seed';

/** Sample content from App-Later-Next, App-Later-Someday and App-Project-Card. */
export function seedLaterSamples(today: string) {
  if (getMeta('seeded_later')) return;
  const d = getDb();
  const now = nowIso();
  d.withTransactionSync(() => {
    const next = (text: string, daysAgo: number | null) => {
      const id = addListTask('next', text);
      if (daysAgo != null) d.runSync('UPDATE task SET came_from_date = ? WHERE id = ?', addDays(today, -daysAgo), id);
    };
    next('Call the bank', 2);
    next('Renew parking permit', 1);
    next('Pick up parcel', 1);
    next('Book New York flights', null);
    // Older than a week: these go in the bundle row.
    next('Fix bike light', 15);
    next('Plan December budget', 20);
    next('Return library books', 36);
    for (const t of ['Learn woodturning', 'Photo book 2025', 'Try the Sunday market', 'Repaint the hallway', 'A weekend by the sea']) {
      addListTask('someday', t);
    }
    const reno = d.getFirstSync<{ id: string }>(`SELECT id FROM project WHERE name = 'Renovation'`);
    if (reno) {
      d.runSync(`UPDATE project SET by_when = 'July' WHERE id = ?`, reno.id);
      const steps: [string, boolean][] = [
        ['Decide which rooms and in what order', true],
        ['Collect reference photos', true],
        ['Measure the bathroom', false],
        ['Ask three contractors for a quote', false],
        ['Choose tiles and fittings', false],
        ['Pick paint for the bedrooms', false],
      ];
      steps.forEach(([text, done], i) =>
        d.runSync(
          `INSERT INTO project_step (id, created_at, updated_at, project_id, position, text, done) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          newId(), now, now, reno.id, i, text, done ? 1 : 0,
        ),
      );
    }
  });
  setMeta('seeded_later', '1');
}

/**
 * Sample weeks for the weekly review and Past weeks: last week and the days of this week
 * before today get habit lines (last week as in App-Weekly-Review: 6/7, 2/3, 5/5, 4/7, 2/7,
 * 19 of 29, orange) and three tasks from last week wait on Next. Added once; days that already
 * have habit lines are left alone.
 */
export function seedReviewSamples(today: string) {
  if (getMeta('seeded_review')) return;
  const d = getDb();
  const lastMonday = addDays(weekStart(today), -7);
  // d = done, o = open (not done), s = "Not today"; 14 days from last Monday.
  const patterns: Record<string, string> = {
    '7-minute workout': 'ddodddd' + 'dddoddd',
    Sport: 'ododooo' + 'dodoooo',
    'Eat healthy': 'dddddss' + 'ddddodd',
    'Read 20 min': 'doooood' + 'ddoddod',
    'In bed at 22:00': 'ddodood' + 'doddddd',
  };
  const habits = d.getAllSync<{ id: string; card_text: string; position: number }>(
    `SELECT id, card_text, position FROM habit WHERE status = 'active'`,
  );
  const now = nowIso();
  d.withTransactionSync(() => {
    for (let i = 0; i < 14; i++) {
      const date = addDays(lastMonday, i);
      if (date >= today) break;
      let added = false;
      for (const h of habits) {
        const p = patterns[h.card_text]?.[i];
        if (!p) continue;
        if (d.getFirstSync('SELECT id FROM task WHERE habit_id = ? AND date = ?', h.id, date)) continue;
        d.runSync(
          `INSERT INTO task (id, created_at, updated_at, text, list, date, position, done, done_at, habit_id, skipped)
           VALUES (?, ?, ?, ?, 'day', ?, ?, ?, ?, ?, ?)`,
          newId(), now, now, h.card_text, date, h.position, p === 'd' ? 1 : 0, p === 'd' ? now : null, h.id, p === 's' ? 1 : 0,
        );
        added = true;
      }
      if (added) d.runSync('INSERT OR IGNORE INTO opened_day (date, opened_at) VALUES (?, ?)', date, now);
    }
    if (habits.length) {
      // Two ordinary tasks done last week (Past weeks → Tasks: Done).
      for (const [text, day] of [['Buy paint samples', 1], ['Call the plumber', 3]] as const) {
        d.runSync(
          `INSERT INTO task (id, created_at, updated_at, text, list, date, position, done, done_at) VALUES (?, ?, ?, ?, 'day', ?, 100, 1, ?)`,
          newId(), now, now, text, addDays(lastMonday, day), now,
        );
      }
      // Not done last week: on Next with the day they came from.
      for (const [text, day] of [['Book train tickets', 2], ['Order printer ink', 3], ['Return the drill', 5]] as const) {
        const id = addListTask('next', text);
        d.runSync('UPDATE task SET came_from_date = ? WHERE id = ?', addDays(lastMonday, day), id);
      }
    }
    const first = getMeta('first_day');
    if (habits.length && (!first || first > lastMonday)) setMeta('first_day', lastMonday);
  });
  setMeta('seeded_review', '1');
}

/**
 * Sample history for Progress: eleven weeks of habit lines before the weekly-review samples
 * (see sampleProgress.ts), plus two ordinary tasks done each day. Added once; the app's first
 * day moves back to the start of that history.
 */
export function seedProgressSamples(today: string) {
  if (getMeta('seeded_progress')) return;
  const d = getDb();
  const habits = d.getAllSync<{ id: string; card_text: string; position: number }>(
    `SELECT id, card_text, position FROM habit WHERE status = 'active'`,
  );
  if (!habits.length) return;
  const lastMonday = addDays(weekStart(today), -7);
  const firstMonday = addDays(lastMonday, -7 * SAMPLE_WEEK_COUNT);
  const byText = new Map(habits.map((h) => [h.card_text, h]));
  const now = nowIso();
  const chores = ['Answer emails', 'Groceries', 'Pay the bills', 'Call Mum', 'Tidy the desk', 'Water the plants', 'Laundry'];
  d.withTransactionSync(() => {
    for (const l of sampleHistory(firstMonday)) {
      const h = byText.get(l.habit);
      if (!h || l.date >= lastMonday) continue;
      if (d.getFirstSync('SELECT id FROM task WHERE habit_id = ? AND date = ?', h.id, l.date)) continue;
      d.runSync(
        `INSERT INTO task (id, created_at, updated_at, text, list, date, position, done, done_at, habit_id, skipped)
         VALUES (?, ?, ?, ?, 'day', ?, ?, ?, ?, ?, 0)`,
        newId(), now, now, h.card_text, l.date, h.position, l.done ? 1 : 0, l.done ? now : null, h.id,
      );
    }
    for (let date = firstMonday; date < lastMonday; date = addDays(date, 1)) {
      const i = Math.round((new Date(date).getTime() / 86_400_000) % chores.length);
      for (const text of [chores[i], chores[(i + 3) % chores.length]]) {
        d.runSync(
          `INSERT INTO task (id, created_at, updated_at, text, list, date, position, done, done_at) VALUES (?, ?, ?, ?, 'day', ?, 100, 1, ?)`,
          newId(), now, now, text, date, now,
        );
      }
      d.runSync('INSERT OR IGNORE INTO opened_day (date, opened_at) VALUES (?, ?)', date, now);
    }
    const first = getMeta('first_day');
    if (!first || first > firstMonday) setMeta('first_day', firstMonday);
  });
  setMeta('seeded_progress', '1');
}

/** Progress test helper: the n latest ticked habit lines of this week (before today) are unticked. */
export function untickThisWeek(n: number, today: string) {
  const d = getDb();
  const rows = d.getAllSync<{ id: string }>(
    `SELECT id FROM task WHERE habit_id IS NOT NULL AND list = 'day' AND done = 1 AND deleted_at IS NULL
     AND date >= ? AND date < ? ORDER BY date DESC, position LIMIT ?`,
    weekStart(today), today, n,
  );
  for (const r of rows) d.runSync('UPDATE task SET done = 0, done_at = NULL, updated_at = ? WHERE id = ?', nowIso(), r.id);
}

/**
 * Progress test helper: this week as if it had just begun (nothing planned so far). The lines of
 * this week before today are removed and today's lines unticked.
 */
export function freshWeek(today: string) {
  const d = getDb();
  d.runSync(`DELETE FROM task WHERE list = 'day' AND date >= ? AND date < ?`, weekStart(today), today);
  d.runSync(`UPDATE task SET done = 0, done_at = NULL WHERE list = 'day' AND date = ?`, today);
}

/** Pretend `days` days have passed: shift every stored date back, then run the midnight rule. */
export function passDays(days: number, today: string) {
  const d = getDb();
  const n = `-${days} days`;
  d.withTransactionSync(() => {
    d.runSync(`UPDATE task SET date = date(date, ?) WHERE date IS NOT NULL`, n);
    d.runSync(`UPDATE task SET came_from_date = date(came_from_date, ?) WHERE came_from_date IS NOT NULL`, n);
    d.runSync(`UPDATE task SET occurrence_date = date(occurrence_date, ?) WHERE occurrence_date IS NOT NULL`, n);
    d.runSync(`UPDATE project_step SET planned_date = date(planned_date, ?) WHERE planned_date IS NOT NULL`, n);
    for (const col of ['start_date', 'end_date', 'ended_on']) {
      d.runSync(`UPDATE repeat_rule SET ${col} = date(${col}, ?) WHERE ${col} IS NOT NULL`, n);
    }
    d.runSync(`UPDATE repeat_exception SET occurrence_date = date(occurrence_date, ?)`, n);
    // opened_day.date is a key: rewrite the rows rather than update them in place.
    const opened = d.getAllSync<{ date: string; opened_at: string }>('SELECT date, opened_at FROM opened_day');
    d.runSync('DELETE FROM opened_day');
    for (const o of opened) {
      d.runSync('INSERT OR IGNORE INTO opened_day (date, opened_at) VALUES (?, ?)', addDays(o.date, -days), o.opened_at);
    }
    for (const key of ['first_day', 'last_midnight_day']) {
      const v = getMeta(key);
      if (v) setMeta(key, addDays(v, -days));
    }
  });
  runMidnight(today);
}

/**
 * Back to the clean sample data (development only): every table is emptied and the seeds run
 * again. Onboarding stays "seen", so the app opens on Today.
 */
export function resetToSeed(today: string) {
  const d = getDb();
  const tables = [
    'milestone', 'review_bar', 'weekly_review', 'review_settings', 'reminder', 'birthday', 'task', 'project_step',
    'project', 'repeat_exception', 'repeat_rule', 'habit_change', 'habit', 'resolution', 'opened_day', 'app_meta',
  ];
  d.withTransactionSync(() => {
    for (const t of tables) d.runSync(`DELETE FROM ${t}`);
  });
  setMeta('onboarding_seen', '1');
  ensureSettings();
  seedIfEmpty(today);
  seedLaterSamples(today);
  seedReviewSamples(today);
  seedProgressSamples(today);
  runMidnight(today);
}

/** Weekly review test helper: forget bars and finished reviews (the sample week is not reviewed again). */
export function resetReviews() {
  const d = getDb();
  d.runSync('DELETE FROM review_bar');
  d.runSync('DELETE FROM weekly_review');
}

/** Repeating tasks of every kind, long names and custom rhythms included (development only). */
export function seedRepeats(today: string) {
  const add = (text: string, unit: RepeatUnit, patch: Partial<RepeatPattern> = {}) =>
    addRepeatingTask(text, { ...ruleForUnit(unit, today), ...patch }, today);
  add('Check the car insurance with the broker, about €1.200 (ends 16/11)', 'year', { month: 10, day_of_month: 16 });
  add('Check the home insurance and the fire cover (ends 15/8)', 'year', { month: 7, day_of_month: 15 });
  add('Have the boiler serviced', 'year', { interval: 2, month: 9, day_of_month: 1 });
  add('Water the plants', 'day', { interval: 3 });
  add('Put the bins out', 'week', { interval: 2, weekdays: [4] });
  add('Call the accountant about the VAT return and the invoices', 'month', { interval: 3, day_of_month: 20 });
  add('Rent', 'month', { month_mode: 'last_day', day_of_month: null });
  add('Timesheet', 'month', { day_of_month: 1 });
  add('Swim', 'week', { weekdays: [2, 6] });
  add('Stand-up', 'week', { weekdays: [1, 2, 3, 4, 5] });
  add('Plan the day', 'day');
}
