import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db.js';
import { cleanOldLines, DAILY_RULE_ID, planOldLines } from '../src/oldLines.js';
import { activeRules, listDay, listNext, pullSince, pushChanges } from '../src/store.js';
import { row, testDb } from './helpers.js';

let db: Db;
const T = '2026-12-22';
const habit = (id: string, card_text: string) => ({
  table: 'habit', id, created_at: '2026-12-22T20:00:00.000Z', updated_at: '2026-12-22T20:00:00.000Z', resolution_id: 'r1',
  card_text, rhythm_type: 'daily', times_per_week: null, weekdays: '[]', needs_choice: 0, choices: '[]', status: 'active',
  valid_from: '2026-12-23', position: 0,
});
const on = (id: string, text: string, date: string, over = {}) => row({ id, text, date, ...over });
const texts = async (d: string) => (await listDay(db, d)).map((t) => t.text).sort();

beforeEach(async () => {
  db = await testDb();
  await pushChanges(db, [
    habit('h1', '7 min workout + wegen'),
    habit('h2', 'Sporten'),
    on('a0', '7min workout + wegen', '2026-12-22'),
    on('p0', 'Daily Prep', '2026-12-22', { done: 1 }),
    on('n1', '7 min workout + wegen', '2026-12-23', { habit_id: 'h1' }),
    on('n2', 'Sporten', '2026-12-23', { habit_id: 'h2' }),
    on('a1', '7min workout + wegen', '2026-12-23'),
    on('s1', 'Sport', '2026-12-23'),
    on('p1', 'Daily Prep', '2026-12-23'),
    on('x1', 'Sportschoenen kopen', '2026-12-23'),
    on('a2', '7min workout + wegen', '2027-01-20', { habit_id: 'gone' }),
    on('s2', 'Sport', '2027-01-20', { habit_id: 'gone2' }),
    on('p2', 'Daily Prep', '2027-01-20', { repeat_rule_id: 'gone3', occurrence_date: '2027-01-20' }),
  ]);
});

describe('old lines clean-up', () => {
  it('the preview changes nothing', async () => {
    const { cursor } = await pullSince(db, 0);
    const out = await cleanOldLines(db, T, false);
    expect(out[0]).toContain('PREVIEW');
    expect(out).toContain('remove "Sport" x2: 2026-12-23 2027-01-20');
    const after = await pullSince(db, cursor);
    expect([after.rows.length, after.records.length]).toEqual([0, 0]);
  });

  it('removes the old lines, keeps the new habits, today and other tasks, and makes Daily Prep repeat', async () => {
    await cleanOldLines(db, T, true);
    expect(await texts('2026-12-22')).toEqual(['7min workout + wegen', 'Daily Prep']);
    expect(await texts('2026-12-23')).toEqual(['7 min workout + wegen', 'Daily Prep', 'Sporten', 'Sportschoenen kopen']);
    expect(await texts('2027-01-20')).toEqual(['Daily Prep']);
    expect((await listDay(db, '2027-01-20'))[0]).toMatchObject({ repeat_rule_id: DAILY_RULE_ID, occurrence_date: '2027-01-20' });
    expect(await activeRules(db, T)).toMatchObject([{ text: 'Daily Prep', unit: 'day', start_date: '2026-12-23', source: 'owner' }]);
  });

  it('runs once: a Daily Prep stopped later does not come back', async () => {
    await cleanOldLines(db, T, true);
    await pushChanges(db, [{ table: 'repeat_rule', id: DAILY_RULE_ID, gone: true, updated_at: '2099-01-01T00:00:00.000Z' }]);
    expect(await cleanOldLines(db, T, true)).toEqual([]);
    expect(await activeRules(db, T)).toEqual([]);
  });

  it('leaves an old line alone when its new habit is not there', async () => {
    await pushChanges(db, [{ table: 'habit', id: 'h2', gone: true, updated_at: '2099-01-01T00:00:00.000Z' }]);
    expect((await planOldLines(db, T)).remove.map((t) => t.id).sort()).toEqual(['a1', 'a2']);
  });

  it('keeps ticked lines and highlights, and takes lines midnight carried to Next', async () => {
    await pushChanges(db, [
      on('a1', '7min workout + wegen', '2026-12-23', { done: 1, updated_at: '2026-12-23T08:00:00.000Z' }),
      on('s2', 'Sport', '2027-01-20', { is_highlight: 1, updated_at: '2026-12-23T08:00:00.000Z' }),
      on('s1', 'Sport', '2026-12-23', { list: 'next', date: null, came_from_date: '2026-12-23', updated_at: '2026-12-24T08:00:00.000Z' }),
    ]);
    await cleanOldLines(db, '2026-12-24', true);
    expect(await texts('2026-12-23')).toContain('7min workout + wegen');
    expect(await texts('2027-01-20')).toEqual(['Daily Prep', 'Sport']);
    expect(await listNext(db)).toEqual([]);
  });

  it('uses a Daily Prep the owner already made, without a second line', async () => {
    const rule = { table: 'repeat_rule', id: 'mine', created_at: 'a', updated_at: '2026-12-22T21:00:00.000Z', text: 'Daily Prep',
      start_date: '2026-12-22', interval: 1, unit: 'day', weekdays: '[]', ends_type: 'never' };
    await pushChanges(db, [rule, on('m1', 'Daily Prep', '2026-12-23', { repeat_rule_id: 'mine', occurrence_date: '2026-12-23' })]);
    await cleanOldLines(db, T, true);
    expect((await activeRules(db, T)).map((r) => r.id)).toEqual(['mine']);
    expect((await listDay(db, '2026-12-23')).filter((t) => t.text === 'Daily Prep').map((t) => t.id)).toEqual(['m1']);
    expect((await listDay(db, '2027-01-20')).find((t) => t.id === 'p2')?.repeat_rule_id).toBe('mine');
  });
});
