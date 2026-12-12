// Repeating tasks through the Claude connector (owner, 12 Dec 2026): rules from Claude are
// marked "from Claude" on every copy, a copy still open does not pile up, and "Stop repeating"
// keeps today. The server side (and a server rule fed through these) is in server/test.
import { ruleIsActive } from '../menu';
import {
  copiesForDay,
  occursOn,
  planDayCopies,
  ruleForUnit,
  ruleFromRow,
  stopAfter,
  stopRepeating,
  type CopyRow,
  type RepeatRule,
} from '../repeat';
import { outgoingChange } from '../sync';

const rule = (unit: 'day' | 'week' | 'month' | 'year', start: string, over: Partial<RepeatRule> = {}): RepeatRule & { id: string } => ({
  ...ruleForUnit(unit, start),
  id: 'r1',
  text: 'Pay rent',
  ended_on: null,
  ...over,
});

const copy = (over: Partial<CopyRow>): CopyRow => ({
  id: 'c1',
  repeat_rule_id: 'r1',
  list: 'day',
  date: null,
  occurrence_date: null,
  done: false,
  deleted_at: null,
  ...over,
});

describe('a rule as stored', () => {
  it('reads weekdays from JSON text; a row without source is the owner’s', () => {
    const row = { ...rule('week', '2026-12-14'), weekdays: '[1]', source: undefined };
    expect(ruleFromRow(row)).toMatchObject({ weekdays: [1], source: 'owner' });
    expect(ruleFromRow({ ...row, source: 'claude' }).source).toBe('claude');
    expect(ruleFromRow({ ...row, weekdays: 'not json' }).weekdays).toEqual([]);
  });
});

describe('copies of a rule Claude added', () => {
  it('are "from Claude"; the owner’s stay the owner’s', () => {
    const claude = rule('year', '2026-12-01', { source: 'claude' });
    const own = rule('year', '2026-12-01', { id: 'r2', text: 'Own', source: 'owner' });
    expect(copiesForDay([claude, own], '2027-12-01', '2027-12-01', [], []).map((c) => c.source)).toEqual(['claude', 'owner']);
  });
});

describe('no pile-up: an open copy comes to the new day instead of a second line', () => {
  const monthly = rule('month', '2026-12-01');

  it('last month’s copy waiting in Next moves onto this month’s day (same id), nothing new is made', () => {
    const waiting = copy({ id: 'dec', list: 'next', occurrence_date: '2026-12-01' });
    const plan = planDayCopies([monthly], '2027-01-01', '2027-01-01', [waiting], []);
    expect(plan).toEqual({ create: [], move: [{ id: 'dec', repeat_rule_id: 'r1', from_occurrence: '2026-12-01' }], remove: [] });
  });

  it('also from Someday and from an earlier card (before midnight moved it)', () => {
    for (const c of [copy({ list: 'someday', occurrence_date: '2026-12-01' }), copy({ list: 'day', date: '2026-12-01', occurrence_date: '2026-12-01' })]) {
      expect(planDayCopies([monthly], '2027-01-01', '2027-01-01', [c], []).move).toHaveLength(1);
    }
  });

  it('a done or deleted earlier copy does not count: a new copy is made', () => {
    for (const c of [copy({ list: 'day', date: '2026-12-01', occurrence_date: '2026-12-01', done: true }), copy({ list: 'next', occurrence_date: '2026-12-01', deleted_at: 'x' })]) {
      const plan = planDayCopies([monthly], '2027-01-01', '2027-01-01', [c], []);
      expect(plan.create).toHaveLength(1);
      expect(plan.move).toEqual([]);
    }
  });

  it('a day ahead gets its copy as before (the open one stays where it is until that day comes)', () => {
    const waiting = copy({ list: 'next', occurrence_date: '2026-12-01' });
    const plan = planDayCopies([monthly], '2027-01-01', '2026-12-20', [waiting], []);
    expect(plan.create).toHaveLength(1);
    expect(plan.move).toEqual([]);
  });

  it('every day and every weekday rules are unchanged', () => {
    const daily = rule('day', '2026-12-01');
    const waiting = copy({ list: 'day', date: '2026-12-31', occurrence_date: '2026-12-31' });
    expect(planDayCopies([daily], '2027-01-01', '2027-01-01', [waiting], []).create).toHaveLength(1);
  });

  it('a copy the owner moved to a later day is left there', () => {
    const later = copy({ list: 'day', date: '2027-01-05', occurrence_date: '2026-12-01' });
    const plan = planDayCopies([monthly], '2027-01-01', '2027-01-01', [later], []);
    expect(plan.move).toEqual([]);
    expect(plan.create).toHaveLength(1);
  });

  it('a later copy is never pulled back to an earlier day', () => {
    const jan = copy({ id: 'jan', list: 'next', occurrence_date: '2027-01-01' });
    const plan = planDayCopies([monthly], '2026-12-01', '2027-01-10', [jan], []);
    expect(plan.move).toEqual([]);
  });

  it('the owner already dealt with this day (Only today’s, moved, done): nothing moves', () => {
    const waiting = copy({ id: 'dec', list: 'next', occurrence_date: '2026-12-01' });
    const ex = [{ repeat_rule_id: 'r1', occurrence_date: '2027-01-01' }];
    expect(planDayCopies([monthly], '2027-01-01', '2027-01-01', [waiting], ex)).toEqual({ create: [], move: [], remove: [] });
    const doneToday = copy({ id: 'janDone', list: 'day', date: '2027-01-01', occurrence_date: '2027-01-01', done: true });
    expect(planDayCopies([monthly], '2027-01-01', '2027-01-01', [waiting, doneToday], [])).toEqual({ create: [], move: [], remove: [] });
  });

  it('two open copies (two phones before a sync): the one on the day stays, the other goes', () => {
    const waiting = copy({ id: 'dec', list: 'next', occurrence_date: '2026-12-01' });
    const today = copy({ id: 'jan', list: 'day', date: '2027-01-01', occurrence_date: '2027-01-01' });
    expect(planDayCopies([monthly], '2027-01-01', '2027-01-01', [waiting, today], [])).toEqual({ create: [], move: [], remove: ['dec'] });
  });

  it('the same answer whatever order the copies come in (phone and website agree)', () => {
    const a = copy({ id: 'a', list: 'next', occurrence_date: '2026-11-01' });
    const b = copy({ id: 'b', list: 'next', occurrence_date: '2026-12-01' });
    const one = planDayCopies([monthly], '2027-01-01', '2027-01-01', [a, b], []);
    const two = planDayCopies([monthly], '2027-01-01', '2027-01-01', [b, a], []);
    expect(one).toEqual(two);
    expect(one.move[0].id).toBe('b');
    expect(one.remove).toEqual(['a']);
  });

  it('weeks away from the app: the days are reached one by one, and the task ends up once, on today', () => {
    // A tiny stand-in for ensureDay + the midnight rule.
    const weekly = rule('week', '2027-01-04'); // Mondays
    let rows: CopyRow[] = [];
    const exceptions: { repeat_rule_id: string; occurrence_date: string }[] = [];
    let n = 0;
    const today = '2027-01-25';
    for (const d of ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']) {
      const plan = planDayCopies([weekly], d, today, rows, exceptions.filter((e) => e.occurrence_date === d));
      for (const c of plan.create) rows.push(copy({ id: `n${++n}`, date: d, occurrence_date: c.occurrence_date }));
      for (const m of plan.move) {
        if (m.from_occurrence) exceptions.push({ repeat_rule_id: m.repeat_rule_id, occurrence_date: m.from_occurrence });
        rows = rows.map((r) => (r.id === m.id ? { ...r, list: 'day', date: d, occurrence_date: d } : r));
      }
      rows = rows.map((r) => (plan.remove.includes(r.id) ? { ...r, deleted_at: 'x' } : r));
    }
    const open = rows.filter((r) => !r.deleted_at && !r.done);
    expect(open).toEqual([copy({ id: 'n1', date: today, occurrence_date: today })]);
    // Reopening a passed day (say on the website) does not bring the old copy back.
    for (const d of ['2027-01-04', '2027-01-11', '2027-01-18']) {
      const plan = planDayCopies([weekly], d, today, rows, exceptions.filter((e) => e.occurrence_date === d));
      expect(plan).toEqual({ create: [], move: [], remove: [] });
    }
  });
});

describe('Stop repeating keeps today', () => {
  const yearly = rule('year', '2026-12-12');

  it('the rule’s last day is today: today’s copy still counts, the next year’s does not', () => {
    const stopped = { ...yearly, ...stopAfter('2027-12-12') };
    expect(stopped.ended_on).toBe('2027-12-12');
    expect(occursOn(stopped, '2027-12-12')).toBe(true);
    expect(occursOn(stopped, '2028-12-12')).toBe(false);
    // A copy already there today is not made again; nothing new is made later.
    expect(copiesForDay([stopped], '2027-12-12', '2027-12-12', [{ repeat_rule_id: 'r1', occurrence_date: '2027-12-12' }], [])).toEqual([]);
    expect(copiesForDay([stopped], '2028-12-12', '2027-12-12', [], [])).toEqual([]);
  });

  it('a rule stopped today has left Menu → Repeating tasks', () => {
    expect(ruleIsActive(yearly, '2027-12-12')).toBe(true);
    expect(ruleIsActive({ ...yearly, ...stopAfter('2027-12-12') }, '2027-12-12')).toBe(false);
  });

  it('a change from a day on still ends the old rule the day before', () => {
    expect(stopRepeating(yearly, '2027-12-12')).toEqual({ ended_on: '2027-12-11' });
  });
});

describe('sync carries a rule’s source', () => {
  it('a repeat rule goes up with its source; other records without', () => {
    const r = outgoingChange('repeat_rule', 'r1', { id: 'r1', text: 'x', source: 'claude' }, 'now');
    expect(r).toMatchObject({ table: 'repeat_rule', source: 'claude', deleted_at: null });
    expect(outgoingChange('habit', 'h1', { id: 'h1', source: 'owner' }, 'now')).not.toHaveProperty('source');
  });
});
