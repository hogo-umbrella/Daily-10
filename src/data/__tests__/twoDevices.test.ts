// Two devices (the phone and the website) that start the same day before seeing each other, and
// a change made while a sync is under way. Real databases; only the server is played.
import { planApply, SYNC_COLUMNS, type SyncRow } from '@/lib/sync';
import { openTestDb, type TestDb } from '../__testing__/nodeDb';

let mockDb: TestDb;
let mockNow = '2026-12-18T07:00:00.000Z';
let mockId = 0;
jest.mock('../db', () => ({
  getDb: () => mockDb,
  nowIso: () => mockNow,
  newId: () => `id-${String(++mockId).padStart(4, '0')}`,
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { serverUrl: 'https://test.invalid' } } } }));
jest.mock('expo-crypto', () => ({}));
jest.mock('expo-linking', () => ({}));
jest.mock('expo-web-browser', () => ({}));
jest.mock('../tokenStore', () => ({
  tokenStore: {
    get: async (k: string) => (k === 'd10_access_expires' ? String(Date.now() + 9_000_000) : 'x'),
    set: async () => {},
    remove: async () => {},
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const repo = require('../repo') as typeof import('../repo');

const OLD = '2026-11-01T09:00:00.000Z';
const DAY = '2026-12-18'; // a Friday

function insert(db: TestDb, table: string, row: Record<string, string | number | null>) {
  const k = Object.keys(row);
  db.runSync(`INSERT INTO ${table} (${k.join(', ')}) VALUES (${k.map(() => '?').join(', ')})`, ...k.map((c) => row[c]));
}

/** A device with a daily habit, a daily and a weekly repeating task, and one task planned for the day. */
function device(): TestDb {
  const db = openTestDb();
  const base = { created_at: OLD, updated_at: OLD };
  insert(db, 'resolution', { id: 'r', ...base, name: 'R', year: 2026 });
  insert(db, 'habit', { id: 'h', ...base, resolution_id: 'r', card_text: 'Run', valid_from: '2026-11-01' });
  insert(db, 'repeat_rule', { id: 'daily', ...base, text: 'Vitamins', start_date: '2026-12-04', interval: 1, unit: 'day', weekdays: '[]', ends_type: 'never' });
  insert(db, 'repeat_rule', { id: 'weekly', ...base, text: 'Bins', start_date: '2026-12-04', interval: 1, unit: 'week', weekdays: '[5]', ends_type: 'never' });
  insert(db, 'task', { id: 'planned', ...base, text: 'Call Anna', list: 'day', date: DAY, position: 7 });
  return db;
}
function startDay(db: TestDb) {
  mockDb = db;
  repo.setMeta('first_day', DAY);
  repo.runMidnight(DAY);
  repo.ensureDay(DAY, DAY);
}
/** What the server passes on from one device to the other. */
function pull(from: TestDb, to: TestDb) {
  const rows = from.getAllSync<SyncRow>('SELECT * FROM task');
  const actions = planApply(rows, {
    keepLinks: true,
    updatedAt: (id) => to.getFirstSync<{ updated_at: string }>('SELECT updated_at FROM task WHERE id = ?', id)?.updated_at,
    pending: new Set(),
    habitIds: new Set(),
    ruleIds: new Set(),
    stepIds: new Set(),
  });
  for (const a of actions) {
    const row = Object.fromEntries(SYNC_COLUMNS.map((c) => [c, a.row[c] as string | number | null]));
    if (a.kind === 'insert') insert(to, 'task', row);
    else to.runSync(`UPDATE task SET ${SYNC_COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...SYNC_COLUMNS.map((c) => row[c]), a.row.id);
  }
}
const lines = (db: TestDb) => {
  mockDb = db;
  return repo.dayLines(DAY).map((l) => ({ id: l.id, text: l.text, done: l.done }));
};

describe('two devices start the same day before seeing each other', () => {
  it('one of each habit and repeating task stays, the same one on both, and the ticked one wins', () => {
    const phone = device();
    const web = device();
    mockNow = '2026-12-18T07:00:00.000Z';
    startDay(phone);
    const run = repo.dayLines(DAY).find((l) => l.text === 'Run')!;
    mockNow = '2026-12-18T07:05:00.000Z';
    repo.setDone(run.id, true);
    mockNow = '2026-12-18T08:00:00.000Z';
    startDay(web);
    pull(phone, web);
    pull(web, phone);
    expect(lines(phone)).toHaveLength(7); // the fault: three lines double

    mockDb = phone;
    expect(repo.removeDoubleLines()).toBe(3);
    mockDb = web;
    expect(repo.removeDoubleLines()).toBe(3);
    const sorted = (db: TestDb) => lines(db).sort((a, b) => a.text.localeCompare(b.text));
    expect(sorted(phone)).toEqual(sorted(web));
    expect(sorted(phone).map((l) => [l.text, l.done])).toEqual([['Bins', false], ['Call Anna', false], ['Run', true], ['Vitamins', false]]);
    expect(sorted(phone).find((l) => l.text === 'Run')?.id).toBe(run.id);

    // Nothing left to do, and opening the day again makes no new ones.
    expect(repo.removeDoubleLines()).toBe(0);
    repo.ensureDay(DAY, DAY);
    expect(lines(web)).toHaveLength(4);
  });

  it('the same task on different days is not a double', () => {
    const phone = device();
    startDay(phone);
    repo.ensureDay('2026-12-19', DAY);
    expect(repo.removeDoubleLines()).toBe(0);
  });

  it('starting the day does not make an old copy look new: a tick on the other device stays', () => {
    const phone = device();
    const web = device();
    startDay(phone);
    mockNow = '2026-12-18T07:05:00.000Z';
    repo.setDone('planned', true);
    mockNow = '2026-12-18T08:00:00.000Z';
    startDay(web); // still has the old, open copy
    pull(web, phone);
    pull(phone, web);
    for (const db of [phone, web]) expect(lines(db).find((l) => l.id === 'planned')?.done).toBe(true);
  });
});

describe('a change made while a sync is under way', () => {
  it('is sent straight after it, without waiting for the two-minute loop', async () => {
    mockDb = openTestDb();
    mockDb.runSync("INSERT OR REPLACE INTO sync_state (key, value) VALUES ('on', '1')");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sync = require('../sync') as typeof import('../sync');
    const sent: number[] = [];
    let answer: () => void = () => {};
    let asked: () => void = () => {};
    const firstAsked = new Promise<void>((r) => (asked = r));
    const before = globalThis.fetch;
    globalThis.fetch = jest.fn((_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body).changes.length);
      const ok = { ok: true, status: 200, json: async () => ({ rows: [], cursor: 1, more: false }) };
      if (sent.length > 1) return Promise.resolve(ok);
      asked();
      return new Promise((r) => (answer = () => r(ok)));
    }) as unknown as typeof fetch;
    try {
      const first = sync.syncNow();
      await firstAsked;
      repo.addTask(DAY, 'typed while waiting');
      answer();
      await first;
      await sync.syncNow(); // joins the follow-up that is already running
      expect(sent.slice(0, 2)).toEqual([0, 1]);
      expect(mockDb.getAllSync('SELECT * FROM sync_outbox')).toEqual([]);
    } finally {
      globalThis.fetch = before;
    }
  });
});

describe('any line anywhere on its own day', () => {
  const texts = (db: TestDb, day = DAY) => {
    mockDb = db;
    return repo.dayLines(day).map((l) => l.text);
  };
  const dragTo = (db: TestDb, order: string[], day = DAY) => {
    mockDb = db;
    const ids = new Map(repo.dayLines(day).map((l) => [l.text, l.id]));
    repo.dragDay(day, DAY, order.map((t) => ids.get(t)!));
  };
  const MIXED = ['Run', 'Call Anna', 'Vitamins', 'Bins'];

  it('a one-off stays between recurring lines, and the next day starts as usual', () => {
    const phone = device();
    startDay(phone);
    expect(texts(phone)).toEqual(['Run', 'Vitamins', 'Bins', 'Call Anna']);
    dragTo(phone, MIXED);
    repo.ensureDay(DAY, DAY);
    expect(texts(phone)).toEqual(MIXED);
    expect(phone.getAllSync('SELECT id FROM repeat_rule WHERE card_order IS NOT NULL')).toEqual([]);
    repo.ensureDay('2026-12-19', DAY);
    expect(texts(phone, '2026-12-19')).toEqual(['Run', 'Vitamins']);
  });

  it('a new recurring order on another day leaves the one-off where it was', () => {
    const phone = device();
    startDay(phone);
    dragTo(phone, MIXED);
    repo.ensureDay('2026-12-19', DAY);
    dragTo(phone, ['Vitamins', 'Run'], '2026-12-19');
    expect(texts(phone)).toEqual(['Vitamins', 'Call Anna', 'Run', 'Bins']);
  });

  it('the website keeps the order from the phone when it opens the day after a sync', () => {
    const phone = device();
    const web = device();
    mockNow = '2026-12-18T07:00:00.000Z';
    startDay(phone);
    mockNow = '2026-12-18T08:00:00.000Z';
    dragTo(phone, MIXED);
    mockDb = web;
    pull(phone, web);
    startDay(web);
    expect(texts(web)).toEqual(MIXED);
  });

  it('and also when it had already made the day itself before the sync', () => {
    const phone = device();
    const web = device();
    insert(phone, 'task', { id: 'second', created_at: OLD, updated_at: OLD, text: 'Mail Bob', list: 'day', date: DAY, position: 8 });
    mockNow = '2026-12-18T07:00:00.000Z';
    startDay(phone);
    const order = ['Run', 'Call Anna', 'Mail Bob', 'Vitamins', 'Bins'];
    mockNow = '2026-12-18T08:00:00.000Z';
    dragTo(phone, order);
    mockNow = '2026-12-18T09:00:00.000Z';
    startDay(web);
    pull(phone, web);
    mockDb = web;
    repo.removeDoubleLines();
    expect(texts(web)).toEqual(order);
    // Back on the phone the same lines stay, in the same order.
    pull(web, phone);
    mockDb = phone;
    repo.removeDoubleLines();
    expect(texts(phone)).toEqual(order);
  });
});
