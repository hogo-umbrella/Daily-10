import { describe, expect, it } from 'vitest';
import {
  ageOn,
  cleanTimeZone,
  clientKind,
  pickTimeZone,
  incomingWins,
  isDuplicate,
  noteOccursOn,
  parseAnyChange,
  parseChange,
  planAddBirthday,
  planAddNote,
  planAddTask,
  shiftYears,
  sourceAfterPush,
  todayIn,
} from '../src/rules.js';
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

describe('birthdays', () => {
  it('checks name, day, month and birth year', () => {
    expect(planAddBirthday(' Lotte  de Vries ', 16, 3, 1986, '2026-12-11')).toEqual({ ok: true, name: 'Lotte de Vries', day: 16, month: 3, birthYear: 1986 });
    expect(planAddBirthday('Lotte', 16, 3, undefined, '2026-12-11')).toMatchObject({ ok: true, birthYear: null });
    expect(planAddBirthday('', 16, 3, null, '2026-12-11').ok).toBe(false);
    expect(planAddBirthday('Lotte', 31, 4, null, '2026-12-11').ok).toBe(false);
    expect(planAddBirthday('Lotte', 29, 2, null, '2026-12-11').ok).toBe(true);
    expect(planAddBirthday('Lotte', 29, 2, 1987, '2026-12-11').ok).toBe(false);
    expect(planAddBirthday('Lotte', 1, 1, 2027, '2026-12-11').ok).toBe(false);
  });
  it('the age is worked out for the year of the day', () => {
    expect(ageOn(1986, '2027-03-16')).toBe(41);
    expect(ageOn(1986, '2028-03-16')).toBe(42);
    expect(ageOn(null, '2027-03-16')).toBeNull();
  });
});

describe('good to know', () => {
  it('a note is one day, today or later', () => {
    expect(planAddNote('Bin day', '2026-12-12', undefined, '2026-12-11')).toEqual({ ok: true, text: 'Bin day', date: '2026-12-12', yearly: false });
    expect(planAddNote('Bin day', '2026-12-10', true, '2026-12-11').ok).toBe(false);
    expect(planAddNote('x'.repeat(201), '2026-12-12', true, '2026-12-11').ok).toBe(false);
  });
  it('a yearly note shows in later years too, also across the new year', () => {
    const once = { from_date: '2026-12-20', until_date: '2026-12-20', repeats_yearly: 0 };
    const yearly = { ...once, repeats_yearly: 1 };
    expect(noteOccursOn(once, '2026-12-20')).toBe(true);
    expect(noteOccursOn(once, '2027-12-20')).toBe(false);
    expect(noteOccursOn(yearly, '2027-12-20')).toBe(true);
    expect(noteOccursOn(yearly, '2028-12-20')).toBe(true);
    expect(noteOccursOn(yearly, '2025-12-20')).toBe(false);
    const span = { from_date: '2026-12-28', until_date: '2027-01-03', repeats_yearly: 1 };
    expect(noteOccursOn(span, '2028-01-02')).toBe(true);
    expect(noteOccursOn(span, '2027-12-27')).toBe(false);
    expect(shiftYears('2028-02-29', 1)).toBe('2029-02-28');
  });
});

describe('sync changes for every table', () => {
  it('without a table it is a task; birthdays and notes are checked', () => {
    expect(parseAnyChange({ id: 'a', updated_at: 'x', gone: true })).toMatchObject({ table: 'task' });
    expect(parseAnyChange({ table: 'birthday', id: 'b', created_at: 'c', updated_at: 'u', name: 'Sam', day: 2, month: 4 }))
      .toMatchObject({ table: 'birthday', kind: 'row', row: { birth_year: null, deleted_at: null } });
    expect(parseAnyChange({ table: 'birthday', id: 'b', created_at: 'c', updated_at: 'u', name: 'Sam', day: 31, month: 4 })).toBeNull();
    expect(parseAnyChange({ table: 'good_to_know', id: 'n', created_at: 'c', updated_at: 'u', text: 'Hi', from_date: '2026-12-01', until_date: '2026-12-02', repeats_yearly: 1 }))
      .toMatchObject({ table: 'good_to_know', kind: 'row', row: { hidden_on: null } });
    expect(parseAnyChange({ table: 'other', id: 'x', updated_at: 'u' })).toBeNull();
  });
});

describe('the owner\'s time zone', () => {
  it('accepts real IANA zones only', () => {
    expect(cleanTimeZone('Europe/Amsterdam')).toBe('Europe/Amsterdam');
    expect(cleanTimeZone('America/Argentina/Buenos_Aires')).toBe('America/Argentina/Buenos_Aires');
    expect(cleanTimeZone('UTC')).toBe('UTC');
    expect(cleanTimeZone('Etc/GMT+5')).toBe('Etc/GMT+5');
    for (const bad of ['Mars/Olympus', '+01:00', '', 'Europe/Amsterdam; DROP TABLE', 'x'.repeat(80), 42, null, undefined]) {
      expect(cleanTimeZone(bad)).toBeNull();
    }
  });
  it('web is the website, everything else a phone', () => {
    expect(clientKind('web')).toBe('web');
    expect(clientKind('ios')).toBe('phone');
    expect(clientKind('android')).toBe('phone');
    expect(clientKind(undefined)).toBe('phone');
  });
  it('prefers the phone\'s latest zone, then the website\'s, then the fallback', () => {
    const fb = 'Europe/Amsterdam';
    expect(pickTimeZone([], fb)).toBe(fb);
    const web = { platform: 'web', tz: 'America/New_York', seen_at: '2026-12-12T10:00:00Z' };
    expect(pickTimeZone([web], fb)).toBe('America/New_York');
    const phone = { platform: 'phone', tz: 'Asia/Tokyo', seen_at: '2026-12-01T10:00:00Z' };
    expect(pickTimeZone([web, phone], fb)).toBe('Asia/Tokyo');
    expect(pickTimeZone([{ platform: 'phone', tz: 'Nowhere/Land', seen_at: '2026-12-12T10:00:00Z' }], fb)).toBe(fb);
  });
});
