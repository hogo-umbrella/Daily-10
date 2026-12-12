import { beforeEach, describe, expect, it } from 'vitest';
// The phone's own pure code: the server's rules must mean the same days to it.
import * as phone from '../../src/lib/repeat';
import { planApplySimple } from '../../src/lib/sync';
import type { Db } from '../src/db.js';
import {
  claudeRuleRecord,
  describeRule,
  firstOccurrenceOnOrAfter,
  occurrencesBetween,
  occursOn,
  ruleFromRecord,
  ruleIsActive,
  type ServerRule,
} from '../src/repeatRules.js';
import { addClaudeRepeatingTask, addClaudeTask, activeRules, listRules, pullSince, pushChanges, repeatsDueOn } from '../src/store.js';
import { row, testDb } from './helpers.js';

const withoutSource = ({ source: _s, ...rest }: Record<string, unknown>) => rest;

const base = (over: Partial<ServerRule> = {}): ServerRule => ({
  id: 'r',
  text: 'x',
  start_date: '2027-01-31',
  interval: 1,
  unit: 'month',
  weekdays: [],
  month_mode: 'day_of_month',
  day_of_month: 31,
  nth: null,
  weekday: null,
  month: null,
  ends_type: 'never',
  end_date: null,
  count: null,
  ended_on: null,
  source: 'owner',
  ...over,
});

describe('the maths, as on the phone', () => {
  it('the 31st falls on the last day of shorter months', () => {
    expect(occurrencesBetween(base(), '2027-01-01', '2027-06-30')).toEqual([
      '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30',
    ]);
  });
  it('29 February every year falls on 28 February in other years', () => {
    const r = ruleFromRecord('r', claudeRuleRecord('r', 'Leap', '2028-02-29', 'yearly', 'now'))!;
    expect(occurrencesBetween(r, '2028-01-01', '2032-12-31')).toEqual(['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
    expect(describeRule(r)).toBe('every year on 29 February');
  });
  it('stopped: the day it was stopped is the last', () => {
    const r = base({ ended_on: '2027-03-31' });
    expect(occursOn(r, '2027-03-31')).toBe(true);
    expect(occursOn(r, '2027-04-30')).toBe(false);
    expect(ruleIsActive(r, '2027-03-31')).toBe(false);
    expect(ruleIsActive(r, '2027-03-30')).toBe(true);
  });
  it('ends after n times or on a date', () => {
    expect(occurrencesBetween(base({ ends_type: 'after_count', count: 2 }), '2027-01-01', '2028-01-01')).toHaveLength(2);
    expect(firstOccurrenceOnOrAfter(base({ ends_type: 'on_date', end_date: '2027-02-15' }), '2027-02-01')).toBeNull();
  });
  it('agrees with the phone on every day for many rule shapes', () => {
    const shapes: Partial<ServerRule>[] = [
      { unit: 'day', interval: 3 },
      { unit: 'week', weekdays: [1, 3, 5], interval: 2 },
      { unit: 'week', weekdays: [1, 2, 3, 4, 5] },
      { unit: 'month', month_mode: 'nth_weekday', nth: -1, weekday: 5, day_of_month: null },
      { unit: 'month', month_mode: 'nth_weekday', nth: 2, weekday: 2, day_of_month: null, interval: 2 },
      { unit: 'month', month_mode: 'last_day', day_of_month: null },
      { unit: 'month', day_of_month: 30, ends_type: 'after_count', count: 7 },
      { unit: 'year', month: 2, day_of_month: 29, start_date: '2028-02-29' },
      { unit: 'year', month: 1, day_of_month: 31, interval: 2, ended_on: '2031-06-01' },
    ];
    for (const s of shapes) {
      const r = base(s);
      const mine = occurrencesBetween(r, '2027-01-01', '2032-12-31');
      expect(mine).toEqual(phone.occurrencesBetween(r, '2027-01-01', '2032-12-31'));
      expect(firstOccurrenceOnOrAfter(r, '2029-05-05')).toEqual(phone.firstOccurrenceOnOrAfter(r, '2029-05-05'));
      expect(describeRule(r)).toEqual(phone.describeRule(r).replace(/^Every/, 'every'));
    }
  });
});

describe('the rule Claude adds is the phone’s own row', () => {
  // The phone's repeat_rule columns (schema.ts migration 1, card_order in 5, source in 10).
  const PHONE_COLUMNS = [
    'id', 'created_at', 'updated_at', 'text', 'start_date', 'interval', 'unit', 'weekdays', 'month_mode', 'day_of_month',
    'nth', 'weekday', 'month', 'ends_type', 'end_date', 'count', 'ended_on', 'card_order', 'source',
  ];
  const NOT_NULL = ['id', 'created_at', 'updated_at', 'text', 'start_date', 'interval', 'unit', 'weekdays', 'ends_type', 'source'];

  it('has every phone column (and no others), NOT NULL ones filled, in the phone’s encoding', () => {
    for (const repeat of ['weekly', 'monthly', 'yearly'] as const) {
      const rec = claudeRuleRecord('id1', 'Pay rent', '2026-12-16', repeat, '2026-12-12T08:00:00.000Z');
      expect(Object.keys(rec).sort()).toEqual([...PHONE_COLUMNS].sort());
      for (const c of NOT_NULL) expect(rec[c]).not.toBeNull();
    }
    // 16 December 2026 is a Wednesday: ISO 3.
    expect(claudeRuleRecord('i', 't', '2026-12-16', 'weekly', 'now')).toMatchObject({ unit: 'week', weekdays: '[3]' });
    expect(claudeRuleRecord('i', 't', '2026-12-16', 'monthly', 'now')).toMatchObject({ unit: 'month', month_mode: 'day_of_month', day_of_month: 16 });
    expect(claudeRuleRecord('i', 't', '2026-12-16', 'yearly', 'now')).toMatchObject({ unit: 'year', month: 12, day_of_month: 16 });
  });

  it('matches the phone’s ready choices (Every week on…, Every month on the…, Every year on…)', () => {
    const day = '2026-12-16';
    const choices = phone.readyChoices(day);
    const pairs = [['weekly', 'week'], ['monthly', 'month_day'], ['yearly', 'year']] as const;
    for (const [repeat, key] of pairs) {
      const rec = claudeRuleRecord('i', 't', day, repeat, 'now');
      const asPhone = phone.ruleFromRow(rec as unknown as phone.RepeatRuleRow);
      expect(phone.matchReadyChoice(asPhone, day)).toBe(key);
    }
  });

  it('end to end: add_task yearly on 1 December → pulled → the phone stores it → on 1 December 2027 a copy "from Claude"', async () => {
    const db = await testDb();
    const r = await addClaudeRepeatingTask(db, 'Pay the dog tax', '2026-12-01', 'yearly', '2026-11-20');
    expect(r).toMatchObject({ ok: true, created: true });
    const pulled = await pullSince(db, 0);
    expect(pulled.records).toHaveLength(1);
    // The phone: planApplySimple, then only the columns its table has (applyRecords).
    const [action] = planApplySimple(pulled.records, { updatedAt: () => undefined, pending: new Set() });
    expect(action.kind).toBe('insert');
    const sent = (action as { row: Record<string, unknown> }).row;
    const stored = Object.fromEntries(PHONE_COLUMNS.filter((c) => c in sent).map((c) => [c, sent[c]]));
    expect(Object.keys(stored).sort()).toEqual([...PHONE_COLUMNS].sort());
    const rule = phone.ruleFromRow(stored as unknown as phone.RepeatRuleRow);
    expect(rule.source).toBe('claude');
    expect(phone.planDayCopies([rule], '2026-12-01', '2026-12-01', [], []).create).toHaveLength(1);
    const plan = phone.planDayCopies([rule], '2027-12-01', '2027-12-01', [], []);
    expect(plan.create).toEqual([{ repeat_rule_id: rule.id, text: 'Pay the dog tax', occurrence_date: '2027-12-01', source: 'claude' }]);
    expect(phone.planDayCopies([rule], '2027-11-30', '2027-11-30', [], []).create).toEqual([]);
  });
});

describe('add_task with repeat, in the database', () => {
  let db: Db;
  beforeEach(async () => {
    db = await testDb();
  });

  it('stores one rule (no day lines), from Claude, and bumps the sync cursor', async () => {
    const before = (await pullSince(db, 0)).cursor;
    const r = await addClaudeRepeatingTask(db, '  Send   the report ', '2026-12-16', 'monthly', '2026-12-12');
    expect(r).toMatchObject({ ok: true, created: true, rule: { text: 'Send the report', unit: 'month', day_of_month: 16, source: 'claude' } });
    const pulled = await pullSince(db, 0);
    expect(pulled.rows).toHaveLength(0);
    expect(pulled.records).toHaveLength(1);
    expect(pulled.records[0]).toMatchObject({ table: 'repeat_rule', source: 'claude', deleted_at: null });
    expect(pulled.cursor).toBeGreaterThan(before);
  });

  it('needs a date, today or later, within a year', async () => {
    expect((await addClaudeRepeatingTask(db, 'x', undefined, 'weekly', '2026-12-12')).ok).toBe(false);
    expect((await addClaudeRepeatingTask(db, 'x', '2026-12-11', 'weekly', '2026-12-12')).ok).toBe(false);
    expect((await addClaudeRepeatingTask(db, 'x', '2028-01-01', 'weekly', '2026-12-12')).ok).toBe(false);
    expect(await listRules(db)).toHaveLength(0);
  });

  it('not twice: the same text already repeats (any case), or the same open task waits on that day or in Next', async () => {
    await addClaudeRepeatingTask(db, 'Pay rent', '2026-12-16', 'monthly', '2026-12-12');
    expect(await addClaudeRepeatingTask(db, 'pay RENT', '2027-01-03', 'yearly', '2026-12-12')).toMatchObject({ created: false, reason: 'rule' });
    await addClaudeTask(db, 'Renew passport', undefined, '2026-12-12');
    expect(await addClaudeRepeatingTask(db, 'renew passport', '2026-12-20', 'yearly', '2026-12-12')).toMatchObject({ created: false, reason: 'task' });
    await pushChanges(db, [row({ id: 'own', text: 'Water plants', date: '2026-12-14' })]);
    expect(await addClaudeRepeatingTask(db, 'Water plants', '2026-12-14', 'weekly', '2026-12-12')).toMatchObject({ created: false, reason: 'task' });
    expect(await listRules(db)).toHaveLength(1);
  });

  it('a stopped rule with that text does not block a new one', async () => {
    await pushChanges(db, [{ table: 'repeat_rule', ...claudeRuleRecord('old', 'Pay rent', '2026-01-01', 'monthly', '2026-01-01T00:00:00.000Z'), ended_on: '2026-06-01' }]);
    expect(await addClaudeRepeatingTask(db, 'Pay rent', '2026-12-16', 'monthly', '2026-12-12')).toMatchObject({ created: true });
  });

  it('a plain task is not added on a day a repeating task with that text falls on', async () => {
    await addClaudeRepeatingTask(db, 'Pay rent', '2026-12-16', 'monthly', '2026-12-12');
    const r = await addClaudeTask(db, 'Pay rent', '2027-01-16', '2026-12-12');
    expect(r).toMatchObject({ ok: true, created: false });
    expect(await addClaudeTask(db, 'Pay rent', '2027-01-17', '2026-12-12')).toMatchObject({ created: true });
  });
});

describe('list_day and list_repeating, in the database', () => {
  let db: Db;
  beforeEach(async () => {
    db = await testDb();
  });

  it('shows a rule on the days it falls on, until the phone has made that day’s line', async () => {
    const r = await addClaudeRepeatingTask(db, 'Bins out', '2026-12-14', 'weekly', '2026-12-12');
    const id = r.ok && r.created ? r.rule.id : '';
    expect((await repeatsDueOn(db, '2026-12-14', '2026-12-12')).map((x) => x.text)).toEqual(['Bins out']);
    expect(await repeatsDueOn(db, '2026-12-15', '2026-12-12')).toEqual([]);
    expect((await repeatsDueOn(db, '2027-06-07', '2026-12-12')).map((x) => x.id)).toEqual([id]);
    // The phone made the line (also when it is done or deleted): not listed twice.
    await pushChanges(db, [row({ id: 'copy', text: 'Bins out', date: '2026-12-14', repeat_rule_id: id, occurrence_date: '2026-12-14', done: 1 })]);
    expect(await repeatsDueOn(db, '2026-12-14', '2026-12-12')).toEqual([]);
    // "Only today's" on the phone (an exception): not shown that day.
    await pushChanges(db, [{ table: 'repeat_exception', id: 'e1', created_at: 'a', updated_at: 'a', repeat_rule_id: id, occurrence_date: '2026-12-21', kind: 'deleted' }]);
    expect(await repeatsDueOn(db, '2026-12-21', '2026-12-12')).toEqual([]);
    // A passed day shows only what is there.
    expect(await repeatsDueOn(db, '2026-12-14', '2026-12-20')).toEqual([]);
  });

  it('list_repeating: running rules only, from the phone too', async () => {
    await addClaudeRepeatingTask(db, 'Bins out', '2026-12-14', 'weekly', '2026-12-12');
    await pushChanges(db, [
      { table: 'repeat_rule', ...withoutSource(claudeRuleRecord('own', 'Call mum', '2026-12-01', 'weekly', '2026-12-01T00:00:00.000Z')) },
      { table: 'repeat_rule', ...claudeRuleRecord('stopped', 'Old', '2026-01-01', 'monthly', '2026-01-01T00:00:00.000Z'), ended_on: '2026-12-12' },
    ]);
    const rules = await activeRules(db, '2026-12-12');
    expect(rules.map((r) => [r.text, r.source])).toEqual([['Call mum', 'owner'], ['Bins out', 'claude']]);
  });
});

describe('a rule keeps its source when the phone sends it back', () => {
  it('Claude’s stays Claude’s (also from older phones that leave source out); the phone cannot make one Claude’s', async () => {
    const db = await testDb();
    const r = await addClaudeRepeatingTask(db, 'Bins out', '2026-12-14', 'weekly', '2026-12-12');
    const id = r.ok && r.created ? r.rule.id : '';
    const rec = (await pullSince(db, 0)).records[0];
    const { source: _s, ...withoutSource } = rec;
    await pushChanges(db, [{ ...withoutSource, text: 'Bins out (green)', updated_at: '2099-01-01T00:00:00.000Z' }]);
    await pushChanges(db, [{ ...rec, id: 'mine', source: 'claude' }]);
    const rules = await listRules(db);
    expect(rules.find((x) => x.id === id)).toMatchObject({ text: 'Bins out (green)', source: 'claude' });
    expect(rules.find((x) => x.id === 'mine')?.source).toBe('owner');
  });
});

describe('copies the phone makes of a rule from Claude', () => {
  it('are stored "from Claude" on the server (so the label survives the round trip); other new tasks stay the owner’s', async () => {
    const db = await testDb();
    const r = await addClaudeRepeatingTask(db, 'Bins out', '2026-12-14', 'weekly', '2026-12-12');
    const id = r.ok && r.created ? r.rule.id : '';
    await pushChanges(db, [
      row({ id: 'copy', text: 'Bins out', date: '2026-12-14', repeat_rule_id: id, occurrence_date: '2026-12-14' }),
      row({ id: 'own', text: 'Own', repeat_rule_id: 'not-a-claude-rule', occurrence_date: '2026-12-14' }),
      row({ id: 'plain', text: 'Plain' }),
    ]);
    const rows = (await pullSince(db, 0)).rows;
    expect(Object.fromEntries(rows.map((t) => [t.id, t.source]))).toEqual({ copy: 'claude', own: 'owner', plain: 'owner' });
  });
});
