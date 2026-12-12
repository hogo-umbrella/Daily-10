import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db.js';
import { addClaudeTask, listDay, listNext, ownerTimeZone, pullSince, pushChanges, rememberTimeZone } from '../src/store.js';
import { migrate } from '../src/db.js';
import { row, testDb } from './helpers.js';

let db: Db;
beforeEach(async () => {
  db = await testDb();
});

describe('add_task in the database', () => {
  it('adds to a day at the end, marked from Claude', async () => {
    await pushChanges(db, [row({ id: 'a', position: 0 }), row({ id: 'b', position: 1, text: 'Walk' })]);
    const r = await addClaudeTask(db, 'Prepare slides', '2026-12-05', '2026-12-05');
    expect(r).toMatchObject({ ok: true, created: true, task: { list: 'day', date: '2026-12-05', position: 2, source: 'claude' } });
    expect((await listDay(db, '2026-12-05')).map((t) => t.text)).toEqual(['Buy milk', 'Walk', 'Prepare slides']);
  });
  it('without a date it goes to Next', async () => {
    const r = await addClaudeTask(db, 'Renew passport', undefined, '2026-12-05');
    expect(r).toMatchObject({ ok: true, task: { list: 'next', date: null, source: 'claude' } });
    expect((await listNext(db)).map((t) => t.text)).toEqual(['Renew passport']);
  });
  it('does not add the same open task twice', async () => {
    await addClaudeTask(db, 'Renew passport', undefined, '2026-12-05');
    const again = await addClaudeTask(db, 'renew passport', undefined, '2026-12-05');
    expect(again).toMatchObject({ ok: true, created: false });
    expect(await listNext(db)).toHaveLength(1);
  });
  it('refuses a passed day and changes nothing', async () => {
    const r = await addClaudeTask(db, 'Too late', '2026-12-01', '2026-12-05');
    expect(r.ok).toBe(false);
    expect((await pullSince(db, 0)).rows).toHaveLength(0);
  });
  it('never touches the owner\'s tasks', async () => {
    await pushChanges(db, [row({ id: 'own', text: 'Buy milk' })]);
    const before = (await pullSince(db, 0)).rows;
    await addClaudeTask(db, 'Buy milk', '2026-12-06', '2026-12-05');
    await addClaudeTask(db, 'Something', '2026-12-05', '2026-12-05');
    const own = (await pullSince(db, 0)).rows.find((t) => t.id === 'own');
    expect(own).toEqual(before[0]);
  });
  it('listDay hides deleted lines and habits set to Not today; Next hides done tasks', async () => {
    await pushChanges(db, [
      row({ id: 'a' }),
      row({ id: 'b', deleted_at: '2026-12-05T09:00:00.000Z' }),
      row({ id: 'c', skipped: 1, habit_id: 'h1' }),
      row({ id: 'd', list: 'next', date: null, done: 1 }),
      row({ id: 'e', list: 'next', date: null, text: 'Open one' }),
    ]);
    expect((await listDay(db, '2026-12-05')).map((t) => t.id)).toEqual(['a']);
    expect((await listNext(db)).map((t) => t.id)).toEqual(['e']);
  });
});

describe('sync', () => {
  it('a newer change replaces, an older one is ignored', async () => {
    await pushChanges(db, [row({ updated_at: '2026-12-05T09:00:00.000Z', text: 'v2' })]);
    await pushChanges(db, [row({ updated_at: '2026-12-05T08:00:00.000Z', text: 'old' })]);
    expect((await listDay(db, '2026-12-05'))[0].text).toBe('v2');
    await pushChanges(db, [row({ updated_at: '2026-12-05T10:00:00.000Z', text: 'v3', done: 1 })]);
    expect((await listDay(db, '2026-12-05'))[0]).toMatchObject({ text: 'v3', done: 1 });
  });
  it('the owner may tick off or move a Claude task; it stays from Claude', async () => {
    const r = await addClaudeTask(db, 'Prepare slides', '2026-12-05', '2026-12-05', new Date('2026-12-05T07:00:00.000Z'));
    if (!r.ok) throw new Error();
    await pushChanges(db, [{ ...r.task, source: 'owner', done: 1, list: 'next', date: null, updated_at: '2026-12-05T12:00:00.000Z' }]);
    const t = (await pullSince(db, 0)).rows.find((x) => x.id === r.task.id)!;
    expect(t).toMatchObject({ done: 1, list: 'next', source: 'claude' });
  });
  it('the phone cannot create a task that looks like Claude\'s', async () => {
    await pushChanges(db, [{ ...row({ id: 'fake' }), source: 'claude' }]);
    expect((await pullSince(db, 0)).rows[0].source).toBe('owner');
  });
  it('a gone change marks the row deleted; an unknown id is ignored', async () => {
    await pushChanges(db, [row()]);
    await pushChanges(db, [{ id: 't1', updated_at: '2026-12-05T11:00:00.000Z', gone: true }, { id: 'nope', updated_at: '2026-12-05T11:00:00.000Z', gone: true }]);
    const rows = (await pullSince(db, 0)).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].deleted_at).toBe('2026-12-05T11:00:00.000Z');
  });
  it('malformed changes are counted as refused and not stored', async () => {
    const r = await pushChanges(db, [row({ list: 'bin' }), row({ id: 'ok' })]);
    expect(r).toEqual({ accepted: 1, refused: 1 });
  });
  it('pull returns only what changed after the cursor, in pages', async () => {
    await pushChanges(db, [row({ id: 'a' }), row({ id: 'b' })]);
    const first = await pullSince(db, 0);
    expect(first.rows.map((r) => r.id)).toEqual(['a', 'b']);
    expect((await pullSince(db, first.cursor)).rows).toHaveLength(0);
    await addClaudeTask(db, 'New from Claude', undefined, '2026-12-05');
    const next = await pullSince(db, first.cursor);
    expect(next.rows.map((r) => r.text)).toEqual(['New from Claude']);
    expect(next.cursor).toBeGreaterThan(first.cursor);
    const many = Array.from({ length: 501 }, (_, i) => row({ id: `m${i}` }));
    await pushChanges(db, many);
    const page = await pullSince(db, next.cursor);
    expect(page.rows).toHaveLength(500);
    expect(page.more).toBe(true);
    expect((await pullSince(db, page.cursor)).rows).toHaveLength(1);
  });
});

describe('one-time clean-up of the jarig tasks', () => {
  it('marks only those ids from Claude deleted, once', async () => {
    const { JARIG_TASK_IDS, removeJarigTasks } = await import('../src/cleanup.js');
    await db.query(`INSERT INTO task (id, created_at, updated_at, text, list, date, source) VALUES ($1, 'a', 'a', 'Papa jarig (78)', 'day', '2027-06-05', 'claude')`, [JARIG_TASK_IDS[10]]);
    await db.query(`INSERT INTO task (id, created_at, updated_at, text, list, date, source) VALUES ($1, 'a', 'a', 'Tess jarig (40)', 'day', '2027-06-19', 'owner')`, [JARIG_TASK_IDS[13]]);
    await db.query(`INSERT INTO task (id, created_at, updated_at, text, list, date, source) VALUES ('other', 'a', 'a', 'Ivo jarig', 'day', '2027-11-07', 'claude')`);
    expect(await removeJarigTasks(db)).toBe(1);
    expect(await removeJarigTasks(db)).toBe(0);
    expect((await listDay(db, '2027-06-05'))).toHaveLength(0);
    expect((await listDay(db, '2027-06-19'))).toHaveLength(1);
    expect((await listDay(db, '2027-11-07'))).toHaveLength(1);
    const pulled = await pullSince(db, 0);
    expect(pulled.rows.find((r) => r.id === JARIG_TASK_IDS[10])?.deleted_at).toBeTruthy();
  });
});

describe('sync of everything else (resolutions, habits, projects, settings…)', () => {
  const habit = (over: Record<string, unknown> = {}) => ({
    table: 'habit',
    id: 'h1',
    created_at: '2026-12-01T08:00:00.000Z',
    updated_at: '2026-12-01T08:00:00.000Z',
    resolution_id: 'r1',
    card_text: 'Read 20 min',
    rhythm_type: 'daily',
    times_per_week: null,
    weekdays: '[]',
    needs_choice: 0,
    deleted_at: null,
    ...over,
  });

  it('stores a phone row and gives it back with its table', async () => {
    const res = await pushChanges(db, [habit()]);
    expect(res).toEqual({ accepted: 1, refused: 0 });
    const p = await pullSince(db, 0);
    expect(p.records).toHaveLength(1);
    expect(p.records[0]).toMatchObject({ table: 'habit', id: 'h1', card_text: 'Read 20 min', resolution_id: 'r1', deleted_at: null });
    expect(p.records[0]).not.toHaveProperty('rev');
  });

  it('keeps the newest copy (last write wins)', async () => {
    await pushChanges(db, [habit({ updated_at: '2026-12-02T08:00:00.000Z', card_text: 'new' })]);
    await pushChanges(db, [habit({ updated_at: '2026-12-01T08:00:00.000Z', card_text: 'old' })]);
    expect((await pullSince(db, 0)).records[0].card_text).toBe('new');
  });

  it('marks a deletion, and a newer save brings the row back', async () => {
    await pushChanges(db, [habit()]);
    await pushChanges(db, [{ table: 'habit', id: 'h1', updated_at: '2026-12-03T08:00:00.000Z', gone: true }]);
    expect((await pullSince(db, 0)).records[0].deleted_at).toBe('2026-12-03T08:00:00.000Z');
    await pushChanges(db, [habit({ updated_at: '2026-12-04T08:00:00.000Z' })]);
    expect((await pullSince(db, 0)).records[0].deleted_at).toBeNull();
  });

  it('refuses unknown tables, nested values and rows that are too big', async () => {
    const res = await pushChanges(db, [
      { ...habit(), table: 'oauth_token' },
      habit({ id: 'h2', weekdays: [1, 2] }),
      habit({ id: 'h3', card_text: 'x'.repeat(30_000) }),
    ]);
    expect(res).toEqual({ accepted: 0, refused: 3 });
  });

  it('shares one cursor with tasks', async () => {
    await pushChanges(db, [row({ id: 't1' }), habit()]);
    const first = await pullSince(db, 0);
    expect(first.rows).toHaveLength(1);
    expect(first.records).toHaveLength(1);
    expect((await pullSince(db, first.cursor)).records).toHaveLength(0);
  });
});

describe('the owner\'s time zone in the database', () => {
  it('keeps the latest zone per kind of device; bad zones change nothing; migrate runs twice', async () => {
    expect(await ownerTimeZone(db, 'Europe/Amsterdam')).toBe('Europe/Amsterdam');
    await rememberTimeZone(db, 'web', 'Europe/London');
    expect(await ownerTimeZone(db, 'Europe/Amsterdam')).toBe('Europe/London');
    await rememberTimeZone(db, 'ios', 'Asia/Tokyo');
    await rememberTimeZone(db, 'ios', 'Not/AZone');
    await rememberTimeZone(db, 'ios', undefined);
    expect(await ownerTimeZone(db, 'Europe/Amsterdam')).toBe('Asia/Tokyo');
    await rememberTimeZone(db, 'android', 'America/Chicago');
    expect(await ownerTimeZone(db, 'Europe/Amsterdam')).toBe('America/Chicago');
    await migrate(db);
    expect(await ownerTimeZone(db, 'Europe/Amsterdam')).toBe('America/Chicago');
  });
});
