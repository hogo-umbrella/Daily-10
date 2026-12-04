// Development seed: the sample data from docs/01-product-spec.md ("Sample data used in
// the designs"), so the app shows the designs' content. Runs once, only in development.
import { dayAndMonth } from '@/lib/dates';
import { getDb, newId, nowIso } from './db';
import { addTask, countResolutions, dayLines, ensureDay, firstDay, getMeta, reorderDay, setMeta } from './repo';

export function seedIfEmpty(today: string) {
  if (getMeta('seeded') || countResolutions() > 0) return;
  const d = getDb();
  const now = nowIso();
  const year = Number(today.slice(0, 4));
  const yearStart = `${year}-01-01`;
  firstDay(today);

  d.withTransactionSync(() => {
    const res = (name: string, position: number) => {
      const id = newId();
      d.runSync(
        `INSERT INTO resolution (id, created_at, updated_at, name, year, position, status) VALUES (?, ?, ?, ?, ?, ?, 'active')`,
        id, now, now, name, year, position,
      );
      return id;
    };
    const move = res('Move', 0);
    const eat = res('Eat healthy', 1);
    const sleep = res('Sleep', 2);
    const reading = res('Reading', 3);

    const habit = (
      resolutionId: string,
      text: string,
      position: number,
      extra: { rhythm?: string; times?: number; needsChoice?: boolean; choices?: object[] } = {},
    ) =>
      d.runSync(
        `INSERT INTO habit (id, created_at, updated_at, resolution_id, card_text, rhythm_type, times_per_week,
          weekdays, needs_choice, choices, status, valid_from, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, 'active', ?, ?)`,
        newId(), now, now, resolutionId, text, extra.rhythm ?? 'daily', extra.times ?? null,
        extra.needsChoice ? 1 : 0, JSON.stringify(extra.choices ?? []), yearStart, position,
      );
    // Card order as in App-Home: workout, Sport, Eat healthy, Read, In bed.
    habit(move, '7-minute workout', 0);
    habit(move, 'Sport', 1, {
      rhythm: 'times_per_week',
      times: 3,
      needsChoice: true,
      choices: [{ text: 'Padel', time: '18:00' }, { text: 'Bike ride, 45 minutes' }, { text: 'Walk' }],
    });
    habit(eat, 'Eat healthy', 2);
    habit(reading, 'Read 20 min', 3);
    habit(sleep, 'In bed at 22:00', 4);

    d.runSync(
      `INSERT INTO repeat_rule (id, created_at, updated_at, text, start_date, interval, unit, month_mode, day_of_month, ends_type)
       VALUES (?, ?, ?, 'Send invoice', ?, 1, 'month', 'day_of_month', 1, 'never')`,
      newId(), now, now, today,
    );

    for (const [kind, time] of [['morning', '07:15'], ['evening', '21:00']]) {
      d.runSync('INSERT INTO reminder (id, created_at, updated_at, kind, time, enabled) VALUES (?, ?, ?, ?, ?, 1)',
        newId(), now, now, kind, time);
    }
    d.runSync(`INSERT INTO review_settings (id, created_at, updated_at, remind_me, weekday, time) VALUES (?, ?, ?, 1, 7, '10:00')`,
      newId(), now, now);

    for (const name of ['Renovation', 'New York trip', 'Garden']) {
      d.runSync(`INSERT INTO project (id, created_at, updated_at, name, status) VALUES (?, ?, ?, ?, 'active')`,
        newId(), now, now, name);
    }

    // Lotte's birthday is on the seed day so the birthday box can be seen; Sam and Dad as in App-Typing.
    const { day, month } = dayAndMonth(today);
    for (const [name, dd, mm] of [['Lotte', day, month], ['Sam', 17, 3], ['Dad', 2, 4]] as const) {
      d.runSync('INSERT INTO birthday (id, created_at, updated_at, name, day, month) VALUES (?, ?, ?, ?, ?, ?)',
        newId(), now, now, name, dd, mm);
    }
  });

  // Today's card from App-Home: the highlight "Kitchen quote" on the first line, then the habits.
  ensureDay(today, today);
  const kitchen = addTask(today, 'Kitchen quote');
  d.runSync('UPDATE task SET is_highlight = 1 WHERE id = ?', kitchen);
  const ids = dayLines(today).map((l) => l.id).filter((id) => id !== kitchen);
  reorderDay([kitchen, ...ids]);
  setMeta('seeded', '1');
}
