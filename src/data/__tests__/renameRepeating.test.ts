// Renaming a repeating task from Menu → Repeating tasks, in the database itself.
import { MIGRATIONS } from '../schema';
import { openTestDb, type TestDb } from '../__testing__/nodeDb';

let mockDb: TestDb;
let mockN = 0;
jest.mock('../db', () => ({
  getDb: () => mockDb,
  nowIso: () => new Date().toISOString(),
  newId: () => `id-${++mockN}`,
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const menu = require('../menuRepo') as typeof import('../menuRepo');
/* eslint-enable @typescript-eslint/no-require-imports */

const T = '2026-12-01T09:00:00.000Z';
const TODAY = '2026-12-22';

function addCopy(id: string, rule: string, date: string | null, done = 0, list = 'day') {
  mockDb.runSync(
    `INSERT INTO task (id, created_at, updated_at, text, list, date, position, done, is_highlight, repeat_rule_id, occurrence_date)
     VALUES (?, ?, ?, 'Old name', ?, ?, 0, ?, 0, ?, ?)`,
    id, T, T, list, date, done, rule, date ?? '2026-12-15',
  );
}
const text = (id: string) => mockDb.getFirstSync<{ text: string }>('SELECT text FROM task WHERE id = ?', id)?.text;

beforeEach(() => {
  mockDb = openTestDb(MIGRATIONS.length);
  mockDb.runSync(
    `INSERT INTO repeat_rule (id, created_at, updated_at, text, start_date, interval, unit, weekdays, ends_type)
     VALUES ('r', ?, ?, 'Old name', '2026-12-01', 1, 'week', '[2]', 'never')`,
    T, T,
  );
  addCopy('past', 'r', '2026-12-08', 1);
  addCopy('pastOpen', 'r', '2026-12-15');
  addCopy('today', 'r', TODAY);
  addCopy('later', 'r', '2026-12-29');
  addCopy('laterDone', 'r', '2027-01-05', 1);
  addCopy('next', 'r', null, 0, 'next');
});

it('the rule and its open lines take the new name; past and done lines keep theirs', () => {
  menu.renameRule('r', '  New\nname ', TODAY);
  const list = menu.listRepeating(TODAY);
  expect(list.map((x) => [x.id, x.text, x.rule.start_date])).toEqual([['r', 'New name', '2026-12-01']]);
  expect(['past', 'pastOpen', 'laterDone'].map(text)).toEqual(['Old name', 'Old name', 'Old name']);
  expect(['today', 'later', 'next'].map(text)).toEqual(['New name', 'New name', 'New name']);
});

it('an empty name changes nothing', () => {
  menu.renameRule('r', '   ', TODAY);
  expect(menu.listRepeating(TODAY)[0].text).toBe('Old name');
  expect(text('today')).toBe('Old name');
});

it('a new name and a new rhythm together: the new rhythm carries the new name', () => {
  menu.renameRule('r', 'New name', TODAY);
  const old = menu.listRepeating(TODAY)[0].rule;
  menu.changeRuleRhythm('r', { ...old, interval: 2, weekdays: [5], start_date: TODAY }, TODAY);
  expect(menu.listRepeating(TODAY).map((x) => [x.text, x.rhythm])).toEqual([['New name', 'every 2 weeks']]);
});
