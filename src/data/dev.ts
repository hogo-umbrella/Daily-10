// Development helpers (never used in a release build):
// - sample data for the Later tab (Next, Someday, project steps), added once;
// - "a day passes": every stored date moves back n days, then the midnight rule runs.
//   This tests midnight without touching the phone's clock.
import { addDays } from '@/lib/dates';
import { getDb, newId, nowIso } from './db';
import { addListTask, getMeta, runMidnight, setMeta } from './repo';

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
