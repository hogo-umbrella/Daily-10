import { describe, expect, it } from 'vitest';
import { incomingWins, isDuplicate, parseChange, planAddTask, sourceAfterPush, todayIn } from '../src/rules.js';
import { row } from './helpers.js';

describe('add_task: where a task lands', () => {
  const today = '2026-12-05';
  it('with a date goes on that day', () => {
    expect(planAddTask('Prepare meeting', '2026-12-10', today)).toEqual({ ok: true, text: 'Prepare meeting', list: 'day', date: '2026-12-10' });
  });
  it('without a date goes to Next', () => {
    expect(planAddTask('Call the bank', undefined, today)).toEqual({ ok: true, text: 'Call the bank', list: 'next', date: null });
    expect(planAddTask('Call the bank', '', today)).toMatchObject({ list: 'next' });
  });
  it('today is allowed, a passed day is refused', () => {
    expect(planAddTask('x', today, today)).toMatchObject({ ok: true, list: 'day' });
    expect(planAddTask('x', '2026-12-04', today)).toMatchObject({ ok: false });
  });
  it('refuses bad dates and dates more than a year ahead', () => {
    expect(planAddTask('x', '2026-02-30', today)).toMatchObject({ ok: false });
    expect(planAddTask('x', '5 Dec', today)).toMatchObject({ ok: false });
    expect(planAddTask('x', '2027-12-07', today)).toMatchObject({ ok: false });
    expect(planAddTask('x', '2027-12-06', today)).toMatchObject({ ok: true });
  });
  it('cleans the text to one line and refuses empty or long text', () => {
    expect(planAddTask('  Buy\n  milk ', undefined, today)).toMatchObject({ ok: true, text: 'Buy milk' });
    expect(planAddTask('   ', undefined, today)).toMatchObject({ ok: false });
    expect(planAddTask('a'.repeat(201), undefined, today)).toMatchObject({ ok: false });
  });
  it('a duplicate is an open, not deleted task with the same text (any case)', () => {
    expect(isDuplicate('buy milk', [{ text: 'Buy milk', done: 0, deleted_at: null }])).toBe(true);
    expect(isDuplicate('buy milk', [{ text: 'Buy milk', done: 1, deleted_at: null }])).toBe(false);
    expect(isDuplicate('buy milk', [{ text: 'Buy milk', done: 0, deleted_at: '2026-12-05T08:00:00Z' }])).toBe(false);
  });
});

describe('sync rules', () => {
  it('last write wins; equal times win (a retried push is harmless)', () => {
    expect(incomingWins('2026-12-05T09:00:00.000Z', null)).toBe(true);
    expect(incomingWins('2026-12-05T09:00:00.000Z', '2026-12-05T08:00:00.000Z')).toBe(true);
    expect(incomingWins('2026-12-05T09:00:00.000Z', '2026-12-05T09:00:00.000Z')).toBe(true);
    expect(incomingWins('2026-12-05T07:00:00.000Z', '2026-12-05T08:00:00.000Z')).toBe(false);
  });
  it('source never changes; new rows from the phone are the owner\'s', () => {
    expect(sourceAfterPush(null)).toBe('owner');
    expect(sourceAfterPush('claude')).toBe('claude');
  });
  it('parses a row and drops a source the phone sends', () => {
    const c = parseChange({ ...row(), source: 'claude' });
    expect(c?.kind).toBe('row');
    expect(c && c.kind === 'row' && 'source' in c.row).toBe(false);
  });
  it('refuses malformed changes', () => {
    expect(parseChange(null)).toBeNull();
    expect(parseChange({ ...row(), list: 'trash' })).toBeNull();
    expect(parseChange({ ...row(), date: '2026-13-01' })).toBeNull();
    expect(parseChange({ ...row(), text: 5 })).toBeNull();
    expect(parseChange({ ...row(), id: '' })).toBeNull();
  });
  it('parses a gone change', () => {
    expect(parseChange({ id: 't1', updated_at: '2026-12-05T10:00:00.000Z', gone: true })).toEqual({ kind: 'gone', id: 't1', updated_at: '2026-12-05T10:00:00.000Z' });
  });
  it('today follows the owner\'s time zone', () => {
    const lateUtc = new Date('2026-12-05T23:30:00Z');
    expect(todayIn('Europe/Amsterdam', lateUtc)).toBe('2026-12-06');
    expect(todayIn('UTC', lateUtc)).toBe('2026-12-05');
  });
});
