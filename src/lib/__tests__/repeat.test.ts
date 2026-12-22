// Repeating tasks: every rule from docs/01-product-spec.md ("Repeating tasks") and
// docs/03-data-model.md ("How repeating tasks are stored", "Rules to test").
import { addDays, isoWeekday } from '../dates';
import {
  copiesForDay,
  daysInMonth,
  describeRule,
  firstOccurrenceOnOrAfter,
  matchReadyChoice,
  newRule,
  occurrencesBetween,
  occursOn,
  ordinal,
  planRename,
  planRuleChange,
  readyChoices,
  ruleForUnit,
  ruleFromMenu,
  groupByRhythm,
  repeatGroup,
  shortRhythm,
  type RepeatPattern,
  stopRepeating,
  type RepeatRule,
} from '../repeat';
import { planMidnight, type MidnightTask } from '../rules';

/** Every day from a to b inclusive. */
function allDays(a: string, b: string): string[] {
  const out: string[] = [];
  for (let k = a; k <= b; k = addDays(k, 1)) out.push(k);
  return out;
}
const day = (k: string) => Number(k.slice(8, 10));
const month = (k: string) => Number(k.slice(5, 7));
const year = (k: string) => Number(k.slice(0, 4));

const THU_1_APRIL = '2027-04-01'; // the spec's example day, a Thursday
const TWO_YEARS_END = '2029-03-31';

function choice(key: string, date = THU_1_APRIL): RepeatRule {
  const c = readyChoices(date).find((x) => x.key === key);
  if (!c?.rule) throw new Error(`no choice ${key}`);
  return newRule(c.rule, 'Send invoice', date);
}

describe('helpers', () => {
  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '31st',
    ]);
  });
  it('days in a month, leap years included', () => {
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2027, 4)).toBe(30);
    expect(daysInMonth(2027, 12)).toBe(31);
  });
});

describe('the seven ready choices, worked out from the day (Thursday 1 April)', () => {
  it('labels as in App-Repeat', () => {
    expect(readyChoices(THU_1_APRIL).map((c) => c.label)).toEqual([
      'Does not repeat',
      'Every day',
      'Every weekday (Monday to Friday)',
      'Every week on Thursday',
      'Every month on the 1st',
      'Every month on the first Thursday',
      'Every year on 1 April',
    ]);
  });

  it('uses "last" when the day is the last such weekday of the month', () => {
    // Fri 30 April 2027 is the last Friday; Thu 29 April the last Thursday; Thu 22 April the fourth.
    expect(readyChoices('2027-04-30')[5].label).toBe('Every month on the last Friday');
    expect(readyChoices('2027-04-29')[5].label).toBe('Every month on the last Thursday');
    expect(readyChoices('2027-04-22')[5].label).toBe('Every month on the fourth Thursday');
    expect(readyChoices('2027-04-08')[5].label).toBe('Every month on the second Thursday');
    expect(readyChoices('2027-04-15')[5].label).toBe('Every month on the third Thursday');
  });

  const range = allDays(THU_1_APRIL, TWO_YEARS_END);

  it('every day: every day for two years', () => {
    expect(occurrencesBetween(choice('day'), THU_1_APRIL, TWO_YEARS_END)).toEqual(range);
  });

  it('every weekday: Monday to Friday for two years', () => {
    expect(occurrencesBetween(choice('weekday'), THU_1_APRIL, TWO_YEARS_END)).toEqual(
      range.filter((k) => isoWeekday(k) <= 5),
    );
  });

  it('every week on Thursday: every Thursday for two years', () => {
    const got = occurrencesBetween(choice('week'), THU_1_APRIL, TWO_YEARS_END);
    expect(got).toEqual(range.filter((k) => isoWeekday(k) === 4));
    expect(got).toHaveLength(105);
  });

  it('every month on the 1st: the 1st of each month for two years', () => {
    const got = occurrencesBetween(choice('month_day'), THU_1_APRIL, TWO_YEARS_END);
    expect(got).toEqual(range.filter((k) => day(k) === 1));
    expect(got).toHaveLength(24);
  });

  it('every month on the first Thursday: the first Thursday of each month for two years', () => {
    const got = occurrencesBetween(choice('month_nth'), THU_1_APRIL, TWO_YEARS_END);
    expect(got).toEqual(range.filter((k) => isoWeekday(k) === 4 && day(k) <= 7));
    expect(got).toHaveLength(24);
  });

  it('every year on 1 April: twice in two years', () => {
    expect(occurrencesBetween(choice('year'), THU_1_APRIL, TWO_YEARS_END)).toEqual(['2027-04-01', '2028-04-01']);
    expect(occurrencesBetween(choice('year'), THU_1_APRIL, '2031-12-31')).toHaveLength(5);
  });

  it('every month on the last Friday: the last Friday of each month', () => {
    const r = choice('month_nth', '2027-04-30');
    const got = occurrencesBetween(r, '2027-04-30', '2029-04-29');
    const lastFridays = allDays('2027-04-30', '2029-04-29').filter(
      (k) => isoWeekday(k) === 5 && month(addDays(k, 7)) !== month(k),
    );
    expect(got).toEqual(lastFridays);
    expect(got).toHaveLength(25) // April 2027 to April 2029;
    expect(got.slice(0, 4)).toEqual(['2027-04-30', '2027-05-28', '2027-06-25', '2027-07-30']);
  });

  it('nth weekday: every month on the second Tuesday', () => {
    const r = choice('month_nth', '2027-04-13');
    expect(describeRule(r)).toBe('Every month on the second Tuesday');
    const got = occurrencesBetween(r, '2027-04-13', '2029-04-12');
    expect(got).toEqual(
      allDays('2027-04-13', '2029-04-12').filter((k) => isoWeekday(k) === 2 && day(k) >= 8 && day(k) <= 14),
    );
  });

  it('the fourth Thursday is not the same as the last Thursday', () => {
    const fourth = choice('month_nth', '2027-04-22');
    // July 2027 has five Thursdays: 1, 8, 15, 22, 29.
    expect(occursOn(fourth, '2027-07-22')).toBe(true);
    expect(occursOn(fourth, '2027-07-29')).toBe(false);
    const last = choice('month_nth', '2027-04-29');
    expect(occursOn(last, '2027-07-29')).toBe(true);
    expect(occursOn(last, '2027-07-22')).toBe(false);
  });

  it('a ready choice is found again from its rule', () => {
    for (const c of readyChoices(THU_1_APRIL)) {
      const r = c.rule ? newRule(c.rule, 'x', THU_1_APRIL) : null;
      expect(matchReadyChoice(r, THU_1_APRIL)).toBe(c.key);
    }
    expect(matchReadyChoice({ ...choice('week'), interval: 2 }, THU_1_APRIL)).toBe('custom');
    expect(matchReadyChoice({ ...choice('month_day'), ends_type: 'after_count', count: 4 }, THU_1_APRIL)).toBe('custom');
  });
});

describe('dates a month does not have', () => {
  it('the 31st falls on the last day of shorter months', () => {
    const r = newRule({ ...ruleForUnit('month', '2027-01-31') }, 'Rent', '2027-01-31');
    expect(occurrencesBetween(r, '2027-01-01', '2028-03-31')).toEqual([
      '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30',
      '2027-07-31', '2027-08-31', '2027-09-30', '2027-10-31', '2027-11-30', '2027-12-31',
      '2028-01-31', '2028-02-29', '2028-03-31',
    ]);
  });

  it('the 29th and 30th fall on 28 (or 29) February', () => {
    const r29 = newRule(ruleForUnit('month', '2027-01-29'), 'x', '2027-01-29');
    expect(occurrencesBetween(r29, '2027-02-01', '2027-03-31')).toEqual(['2027-02-28', '2027-03-29']);
    expect(occurrencesBetween(r29, '2028-02-01', '2028-02-29')).toEqual(['2028-02-29']);
    const r30 = newRule(ruleForUnit('month', '2027-01-30'), 'x', '2027-01-30');
    expect(occurrencesBetween(r30, '2027-02-01', '2027-03-31')).toEqual(['2027-02-28', '2027-03-30']);
  });

  it('29 February every year falls on 28 February in non-leap years', () => {
    const r = choice('year', '2028-02-29');
    expect(describeRule(r)).toBe('Every year on 29 February');
    expect(occurrencesBetween(r, '2028-01-01', '2032-12-31')).toEqual([
      '2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29',
    ]);
  });

  it('every month on the last day', () => {
    const r = newRule({ ...ruleForUnit('month', THU_1_APRIL), month_mode: 'last_day' }, 'x', THU_1_APRIL);
    expect(describeRule(r)).toBe('Every month on the last day');
    expect(occurrencesBetween(r, THU_1_APRIL, '2028-03-31').map(day)).toEqual([
      30, 31, 30, 31, 31, 30, 31, 30, 31, 31, 29, 31,
    ]);
  });
});

describe('the three ways of ending', () => {
  const base = choice('month_day');

  it('never: still going in ten years', () => {
    expect(occursOn(base, '2037-04-01')).toBe(true);
    expect(occurrencesBetween(base, THU_1_APRIL, '2037-03-31')).toHaveLength(120);
  });

  it('on a date: the end date is the last possible day', () => {
    const r: RepeatRule = { ...base, ends_type: 'on_date', end_date: '2027-08-01' };
    expect(occurrencesBetween(r, THU_1_APRIL, TWO_YEARS_END)).toEqual([
      '2027-04-01', '2027-05-01', '2027-06-01', '2027-07-01', '2027-08-01',
    ]);
    const r2: RepeatRule = { ...r, end_date: '2027-07-31' };
    expect(occurrencesBetween(r2, THU_1_APRIL, TWO_YEARS_END)).toHaveLength(4);
  });

  it('after n times: exactly n copies', () => {
    const r: RepeatRule = { ...base, interval: 3, ends_type: 'after_count', count: 4 };
    expect(describeRule(r)).toBe('Every 3 months on the 1st, 4 times');
    expect(occurrencesBetween(r, THU_1_APRIL, '2035-01-01')).toEqual([
      '2027-04-01', '2027-07-01', '2027-10-01', '2028-01-01',
    ]);
    expect(occursOn(r, '2028-04-01')).toBe(false);
  });

  it('after n times counts from the start, even when asked for a later window', () => {
    const r: RepeatRule = { ...choice('week'), ends_type: 'after_count', count: 3 };
    expect(occurrencesBetween(r, '2027-04-10', '2027-12-31')).toEqual(['2027-04-15']);
  });

  it('describes the end in the sentence', () => {
    const r: RepeatRule = { ...choice('year'), ends_type: 'on_date', end_date: '2030-04-01' };
    expect(describeRule(r)).toBe('Every year on 1 April, until 1 April 2030');
  });
});

describe('interval more than 1', () => {
  it('every 2 weeks on Monday and Thursday', () => {
    const r = newRule({ ...ruleForUnit('week', THU_1_APRIL), interval: 2, weekdays: [1, 4] }, 'x', THU_1_APRIL);
    expect(describeRule(r)).toBe('Every 2 weeks on Monday and Thursday');
    expect(shortRhythm(r)).toBe('every 2 weeks');
    // Week of Mon 29 March (Thu 1 April is in it, Monday before the start does not count),
    // then the week of Mon 12 April, then 26 April.
    expect(occurrencesBetween(r, '2027-03-25', '2027-05-10')).toEqual([
      '2027-04-01', '2027-04-12', '2027-04-15', '2027-04-26', '2027-04-29', '2027-05-10',
    ]);
  });

  it('every 3 days', () => {
    const r = newRule({ ...ruleForUnit('day', THU_1_APRIL), interval: 3 }, 'x', THU_1_APRIL);
    expect(describeRule(r)).toBe('Every 3 days');
    expect(occurrencesBetween(r, THU_1_APRIL, '2027-04-12')).toEqual(['2027-04-01', '2027-04-04', '2027-04-07', '2027-04-10']);
  });

  it('every 2 years', () => {
    const r = newRule({ ...ruleForUnit('year', THU_1_APRIL), interval: 2 }, 'x', THU_1_APRIL);
    expect(describeRule(r)).toBe('Every 2 years on 1 April');
    expect(occurrencesBetween(r, THU_1_APRIL, '2033-12-31')).toEqual(['2027-04-01', '2029-04-01', '2031-04-01', '2033-04-01']);
  });

  it('every 2 months on the last Friday', () => {
    const r = newRule({ ...ruleForUnit('month', '2027-04-30'), interval: 2, month_mode: 'nth_weekday', nth: -1, weekday: 5 }, 'x', '2027-04-30');
    expect(occurrencesBetween(r, '2027-04-01', '2027-10-31')).toEqual(['2027-04-30', '2027-06-25', '2027-08-27', '2027-10-29']);
  });

  it('nothing before the start date', () => {
    expect(occurrencesBetween(choice('day'), '2027-03-01', '2027-04-02')).toEqual(['2027-04-01', '2027-04-02']);
  });
});

describe('the short rhythm on the card and the sentence in the sheet', () => {
  it('short forms from the spec', () => {
    expect(shortRhythm(choice('day'))).toBe('every day');
    expect(shortRhythm(choice('weekday'))).toBe('weekdays');
    expect(shortRhythm(choice('week'))).toBe('every Thursday');
    expect(shortRhythm(choice('month_day'))).toBe('every month, 1st');
    expect(shortRhythm(choice('month_nth'))).toBe('every month, 1st Thu');
    expect(shortRhythm(choice('month_nth', '2027-04-30'))).toBe('every month, last Fri');
    expect(shortRhythm(choice('year'))).toBe('every year, 1 Apr');
  });

  it('custom: the shortest clear form', () => {
    const r = choice('week');
    expect(shortRhythm({ ...r, weekdays: [1, 4] })).toBe('every Mon, Thu');
    expect(shortRhythm({ ...r, interval: 3 })).toBe('every 3 weeks');
    expect(shortRhythm({ ...choice('day'), interval: 2 })).toBe('every 2 days');
    expect(shortRhythm({ ...choice('month_day'), interval: 3 })).toBe('every 3 months');
    expect(shortRhythm({ ...choice('month_day'), month_mode: 'last_day' })).toBe('every month, last day');
    expect(shortRhythm({ ...choice('year'), interval: 2 })).toBe('every 2 years');
  });

  it('sentences', () => {
    expect(describeRule(choice('day'))).toBe('Every day');
    expect(describeRule(choice('weekday'))).toBe('Every weekday');
    expect(describeRule(choice('week'))).toBe('Every week on Thursday');
    expect(describeRule(choice('month_day'))).toBe('Every month on the 1st');
    expect(describeRule({ ...choice('week'), weekdays: [1, 3, 5] })).toBe('Every week on Monday, Wednesday and Friday');
    expect(describeRule({ ...choice('day'), ends_type: 'after_count', count: 1 })).toBe('Every day, once');
    expect(describeRule({ ...choice('week'), interval: 2, weekdays: [1, 4], ends_type: 'after_count', count: 10 })).toBe(
      'Every 2 weeks on Monday and Thursday, 10 times',
    );
  });
});

describe('Stop repeating', () => {
  it('ends the rule the day before; past days keep their copies', () => {
    const r = choice('month_day');
    const patch = stopRepeating(r, '2027-09-01');
    expect(patch).toEqual({ ended_on: '2027-08-31' });
    const ended = { ...r, ...patch };
    expect(occursOn(ended, '2027-08-01')).toBe(true);
    expect(occursOn(ended, '2027-09-01')).toBe(false);
    expect(occurrencesBetween(ended, THU_1_APRIL, TWO_YEARS_END)).toHaveLength(5);
  });
});

describe('copies are created only when a day is opened or reached', () => {
  const invoice: RepeatRule = { ...choice('month_day'), id: 'r1' };
  const daily: RepeatRule = { ...choice('day'), id: 'r2', text: 'Water plants' };

  it('gives copies for that one day only, never ahead', () => {
    expect(copiesForDay([invoice, daily], '2027-05-01', '2027-05-01', [], [])).toEqual([
      { repeat_rule_id: 'r1', text: 'Send invoice', occurrence_date: '2027-05-01', source: 'owner' },
      { repeat_rule_id: 'r2', text: 'Water plants', occurrence_date: '2027-05-01', source: 'owner' },
    ]);
    expect(copiesForDay([invoice], '2027-05-02', '2027-05-01', [], [])).toEqual([]);
  });

  it('never twice: an existing copy (also a deleted, moved or done one) blocks a new one', () => {
    const existing = [{ repeat_rule_id: 'r1', occurrence_date: '2027-05-01' }];
    expect(copiesForDay([invoice], '2027-05-01', '2027-05-01', existing, [])).toEqual([]);
  });

  it('"Only today\'s": the exception keeps that copy away, next month it is back', () => {
    const exceptions = [{ repeat_rule_id: 'r1', occurrence_date: '2027-05-01' }];
    expect(copiesForDay([invoice], '2027-05-01', '2027-05-01', [], exceptions)).toEqual([]);
    expect(copiesForDay([invoice], '2027-06-01', '2027-05-01', [], exceptions)).toHaveLength(1);
  });

  it('a passed day that was never opened gets the copies of rhythms that go to Next, not of every-day ones', () => {
    expect(copiesForDay([invoice, daily], '2027-05-01', '2027-05-03', [], [])).toEqual([
      { repeat_rule_id: 'r1', text: 'Send invoice', occurrence_date: '2027-05-01', source: 'owner' },
    ]);
  });

  it('a stopped rule gives no copies', () => {
    const stopped = { ...invoice, ended_on: '2027-04-30' };
    expect(copiesForDay([stopped], '2027-05-01', '2027-05-01', [], [])).toEqual([]);
  });

  it('a new copy is never the highlight (it does not carry over)', () => {
    for (const c of copiesForDay([invoice], '2027-05-01', '2027-05-01', [], [])) {
      expect(c).not.toHaveProperty('is_highlight');
    }
  });
});

describe('rename or a changed rule from a day on', () => {
  const r: RepeatRule = { ...choice('month_day'), id: 'r1' };

  it('a changed rule: the old one ends the day before, a new one starts on that day', () => {
    const next = ruleForUnit('week', '2027-06-01');
    const plan = planRuleChange(r, '2027-06-01', next, 'Send invoice');
    expect(plan.kind).toBe('split');
    if (plan.kind !== 'split') return;
    expect(plan.ended_on).toBe('2027-05-31');
    expect(plan.rule.start_date).toBe('2027-06-01');
    const old = { ...r, ended_on: plan.ended_on };
    // Earlier days keep what they had.
    expect(occurrencesBetween(old, THU_1_APRIL, '2027-12-31')).toEqual(['2027-04-01', '2027-05-01']);
    expect(occursOn(plan.rule, '2027-06-01')).toBe(true); // a Tuesday
    expect(occursOn(plan.rule, '2027-06-08')).toBe(true);
    expect(occursOn(plan.rule, '2027-07-01')).toBe(false);
  });

  it('a rule changed on its own first day is simply updated', () => {
    const plan = planRuleChange(r, THU_1_APRIL, ruleForUnit('week', THU_1_APRIL), 'Send invoice');
    expect(plan.kind).toBe('update');
  });

  it('the same rule again changes nothing', () => {
    expect(planRuleChange(r, '2027-06-01', { ...r }, 'Send invoice').kind).toBe('none');
  });

  it('rename from a day on: old rule ended, new rule with the new name and the same days', () => {
    const plan = planRename(r, '2027-06-01', 'Send invoices');
    expect(plan.kind).toBe('split');
    if (plan.kind !== 'split') return;
    expect(plan.ended_on).toBe('2027-05-31');
    expect(plan.rule.text).toBe('Send invoices');
    expect(occurrencesBetween(plan.rule, '2027-06-01', '2027-12-31')).toEqual(
      occurrencesBetween(r, '2027-06-01', '2027-12-31'),
    );
  });

  it('rename keeps the rhythm of "every 2 weeks" and the copies left of "n times"', () => {
    const r2: RepeatRule = {
      ...newRule({ ...ruleForUnit('week', THU_1_APRIL), interval: 2, weekdays: [1, 4] }, 'x', THU_1_APRIL),
      ends_type: 'after_count',
      count: 6,
    };
    // Copies: 1 Apr, 12 Apr, 15 Apr, 26 Apr, 29 Apr, 10 May. Rename on 13 April.
    const plan = planRename(r2, '2027-04-13', 'y');
    expect(plan.kind).toBe('split');
    if (plan.kind !== 'split') return;
    expect(occurrencesBetween(plan.rule, '2027-04-13', '2027-12-31')).toEqual([
      '2027-04-15', '2027-04-26', '2027-04-29', '2027-05-10',
    ]);
    expect(firstOccurrenceOnOrAfter(r2, '2027-04-13')).toBe('2027-04-15');
  });
});

describe('midnight with repeating tasks', () => {
  const rules: Record<string, RepeatRule> = {
    day: choice('day'),
    weekday: choice('weekday'),
    week: choice('week'),
    month: choice('month_day'),
    year: choice('year'),
    every2days: { ...choice('day'), interval: 2 },
  };
  const t = (id: string, rule: string | null): MidnightTask => ({
    id, list: 'day', date: '2027-04-01', done: false, habit_id: null, repeat_rule_id: rule, deleted_at: null, skipped: false,
  });

  it('every-day and every-weekday copies are dropped; other rhythms go to Next with their day', () => {
    const plan = planMidnight(
      [t('a', 'day'), t('b', 'weekday'), t('c', 'week'), t('d', 'month'), t('e', 'year'), t('f', 'every2days'), t('g', null)],
      '2027-04-02',
      (id) => rules[id],
    );
    expect(plan.drop.sort()).toEqual(['a', 'b']);
    expect(plan.toNext).toEqual([
      { id: 'c', came_from_date: '2027-04-01' },
      { id: 'd', came_from_date: '2027-04-01' },
      { id: 'e', came_from_date: '2027-04-01' },
      { id: 'f', came_from_date: '2027-04-01' },
      { id: 'g', came_from_date: '2027-04-01' },
    ]);
  });

  it('a done copy stays where it is', () => {
    const plan = planMidnight([{ ...t('a', 'month'), done: true }], '2027-04-02', (id) => rules[id]);
    expect(plan.toNext).toEqual([]);
    expect(plan.drop).toEqual([]);
  });
});

describe('ruleForUnit (Custom: the defaults when the unit changes)', () => {
  it('works from the day', () => {
    expect(ruleForUnit('week', THU_1_APRIL)).toMatchObject({ unit: 'week', interval: 1, weekdays: [4] });
    expect(ruleForUnit('month', THU_1_APRIL)).toMatchObject({ unit: 'month', month_mode: 'day_of_month', day_of_month: 1 });
    expect(ruleForUnit('year', THU_1_APRIL)).toMatchObject({ unit: 'year', month: 4, day_of_month: 1 });
    expect(year(ruleForUnit('day', THU_1_APRIL).start_date)).toBe(2027);
  });
});

describe('Menu → Repeating tasks → Add a repeating task (owner change, 5 Dec 2026)', () => {
  const today = '2026-12-05'; // a Saturday

  it('makes a rule from the typed text and the chosen rhythm, starting today', () => {
    const r = ruleFromMenu('  Water the plants ', ruleForUnit('day', today), today);
    expect(r).not.toBeNull();
    expect(r!.text).toBe('Water the plants');
    expect(r!.start_date).toBe(today);
    expect(r!.ended_on).toBeNull();
    expect(shortRhythm(r!)).toBe('every day');
  });

  it('every ready choice that includes today puts a copy on today\'s card', () => {
    // Today is a Saturday, so "Every weekday" is the one ready choice that skips today.
    for (const c of readyChoices(today)) {
      if (!c.rule || c.key === 'weekday') continue;
      const r = ruleFromMenu('Task', { ...c.rule, start_date: today }, today)!;
      const copies = copiesForDay([{ ...r, id: 'new' }], today, today, [], []);
      expect(copies).toEqual([{ repeat_rule_id: 'new', text: 'Task', occurrence_date: today, source: 'owner' }]);
    }
  });

  it('a rhythm that does not fall on today starts later, not today', () => {
    const weekdays = readyChoices(today).find((c) => c.key === 'weekday')!.rule!;
    const w = { ...ruleFromMenu('Stand-up', weekdays, today)!, id: 'w' };
    expect(copiesForDay([w], today, today, [], [])).toEqual([]);
    expect(firstOccurrenceOnOrAfter(w, today)).toBe('2026-12-07');
    // Every week on Monday, made on a Saturday.
    const monday = { ...ruleForUnit('week', today), weekdays: [1] };
    const r = { ...ruleFromMenu('Bins out', monday, today)!, id: 'r' };
    expect(copiesForDay([r], today, today, [], [])).toEqual([]);
    expect(firstOccurrenceOnOrAfter(r, today)).toBe('2026-12-07');
  });

  it('the start date is today even when the sheet gives another day', () => {
    const r = ruleFromMenu('Task', { ...ruleForUnit('day', '2026-01-01') }, today)!;
    expect(r.start_date).toBe(today);
  });

  it('no text or "Does not repeat" makes nothing', () => {
    expect(ruleFromMenu('   ', ruleForUnit('day', today), today)).toBeNull();
    expect(ruleFromMenu('Task', null, today)).toBeNull();
  });
});

describe('Menu → Repeating tasks, grouped by how often', () => {
  const at = (unit: Parameters<typeof ruleForUnit>[0], patch: Partial<RepeatPattern> = {}) => ({ ...ruleForUnit(unit, THU_1_APRIL), ...patch });
  const g = (p: RepeatPattern) => [repeatGroup(p).heading, repeatGroup(p).when];

  it('the heading says how often, the row only the day', () => {
    expect(g(at('day'))).toEqual(['Every day', '']);
    expect(g(at('week', { weekdays: [5] }))).toEqual(['Every week', 'Friday']);
    expect(g(at('week', { weekdays: [4, 1] }))).toEqual(['Every week', 'Mon, Thu']);
    expect(g(at('week', { weekdays: [1, 2, 3, 4, 5] }))).toEqual(['Every week', 'Mon to Fri']);
    expect(g(at('month', { day_of_month: 1 }))).toEqual(['Every month', 'the 1st']);
    expect(g(at('month', { month_mode: 'last_day' }))).toEqual(['Every month', 'last day']);
    expect(g(at('month', { month_mode: 'nth_weekday', nth: -1, weekday: 5 }))).toEqual(['Every month', 'last Fri']);
    expect(g(at('year', { month: 10, day_of_month: 16 }))).toEqual(['Every year', '16 Oct']);
  });

  it('custom rhythms get their own heading; all seven days is every day', () => {
    expect(g(at('day', { interval: 3 }))).toEqual(['Every 3 days', '']);
    expect(g(at('week', { interval: 2, weekdays: [5] }))).toEqual(['Every 2 weeks', 'Friday']);
    expect(g(at('month', { interval: 3, day_of_month: 20 }))).toEqual(['Every 3 months', 'the 20th']);
    expect(g(at('year', { interval: 2 }))).toEqual(['Every 2 years', '1 Apr']);
    expect(g(at('week', { weekdays: [1, 2, 3, 4, 5, 6, 7] }))).toEqual(['Every day', '']);
    expect(g(at('week', { weekdays: [] }))).toEqual(['Every week', 'Thursday']);
  });

  it('headings run from most to least often, rows in calendar order', () => {
    const item = (text: string, rule: RepeatPattern) => ({ text, rule });
    const out = groupByRhythm([
      item('dec', at('year', { month: 12, day_of_month: 1 })),
      item('oct a', at('year', { month: 10, day_of_month: 16 })),
      item('oct b', at('year', { month: 10, day_of_month: 16 })),
      item('2 years', at('year', { interval: 2 })),
      item('last', at('month', { month_mode: 'last_day' })),
      item('1st', at('month', { day_of_month: 1 })),
      item('3 months', at('month', { interval: 3 })),
      item('2 weeks', at('week', { interval: 2 })),
      item('friday', at('week', { weekdays: [5] })),
      item('3 days', at('day', { interval: 3 })),
      item('10 days', at('day', { interval: 10 })),
      item('daily', at('day')),
    ]);
    expect(out.map((x) => [x.heading, x.items.map((i) => i.text)])).toEqual([
      ['Every day', ['daily']],
      ['Every 3 days', ['3 days']],
      ['Every week', ['friday']],
      ['Every 10 days', ['10 days']],
      ['Every 2 weeks', ['2 weeks']],
      ['Every month', ['1st', 'last']],
      ['Every 3 months', ['3 months']],
      ['Every year', ['oct a', 'oct b', 'dec']],
      ['Every 2 years', ['2 years']],
    ]);
    expect(groupByRhythm([])).toEqual([]);
  });
});
