import {
  birthdayFallsOn,
  birthdaysToShow,
  closeBirthdayLabel,
  birthdayText,
  dayInput,
  isoWeekNumber,
  normaliseTime,
  parseTime,
  pastWeekStarts,
  planNotifications,
  remindersOnText,
  reviewShort,
  reviewSummary,
  scoreColour,
  sortBirthdays,
  validBirthday,
  weekMonthLabel,
  weekRangeText,
  DEFAULT_REMINDERS,
  DEFAULT_REVIEW,
} from '../reminders';
import { ruleIsActive } from '../menu';
import { newRule, ruleForUnit } from '../repeat';

describe('times', () => {
  it('parses and normalises 24-hour times', () => {
    expect(parseTime('07:15')).toEqual({ h: 7, m: 15 });
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('7:5')).toBeNull();
    expect(normaliseTime('7:05')).toBe('07:05');
    expect(normaliseTime('21:60')).toBeNull();
  });
  it('summaries', () => {
    expect(remindersOnText(DEFAULT_REMINDERS)).toBe('2 on');
    expect(remindersOnText([{ enabled: false }, { enabled: true }])).toBe('1 on');
    expect(reviewSummary(DEFAULT_REVIEW)).toBe('Sunday 10:00');
    expect(reviewSummary({ ...DEFAULT_REVIEW, remind_me: false })).toBe('Off');
    expect(reviewShort(DEFAULT_REVIEW)).toBe('Sun 10:00');
  });
});

describe('planNotifications', () => {
  // Saturday 5 December 2026, 08:00 local.
  const now = new Date(2026, 11, 5, 8, 0, 0);

  it('plans one message per moment for a week, skipping times already passed', () => {
    const p = planNotifications(now, DEFAULT_REMINDERS, DEFAULT_REVIEW, { openToday: 3 });
    // Today: morning 07:15 has passed; evening 21:00 is still to come.
    expect(p[0].id).toBe('evening-2026-12-05');
    expect(p.filter((n) => n.kind === 'morning')).toHaveLength(6);
    expect(p.filter((n) => n.kind === 'evening')).toHaveLength(7);
    const review = p.filter((n) => n.kind === 'review');
    expect(review.map((n) => n.id)).toEqual(['review-2026-12-06']);
    expect(review[0].at.getHours()).toBe(10);
  });

  it('sends no evening check today when nothing is open', () => {
    const p = planNotifications(now, DEFAULT_REMINDERS, DEFAULT_REVIEW, { openToday: 0 });
    expect(p.find((n) => n.id === 'evening-2026-12-05')).toBeUndefined();
    expect(p.find((n) => n.id === 'evening-2026-12-06')).toBeDefined();
  });

  it('respects switches, Remind me and reviewed weeks', () => {
    const off = DEFAULT_REMINDERS.map((r) => ({ ...r, enabled: r.kind === 'morning' }));
    const p = planNotifications(now, off, { ...DEFAULT_REVIEW, remind_me: false }, { openToday: 1 });
    expect(p.every((n) => n.kind === 'morning')).toBe(true);
    const q = planNotifications(now, DEFAULT_REMINDERS, DEFAULT_REVIEW, {
      openToday: 1, reviewedWeeks: new Set(['2026-11-30']),
    });
    expect(q.find((n) => n.kind === 'review')).toBeUndefined();
  });

  it('uses the chosen review day and time', () => {
    const p = planNotifications(now, [], { remind_me: true, weekday: 3, time: '19:30' }, { openToday: 1 });
    expect(p.map((n) => n.id)).toEqual(['review-2026-12-09']);
    expect(p[0].at.getMinutes()).toBe(30);
  });
});

describe('birthdays', () => {
  it('formats, validates and sorts', () => {
    expect(birthdayText(16, 3)).toBe('16 March');
    expect(validBirthday(29, 2)).toBe(true);
    expect(validBirthday(31, 4)).toBe(false);
    expect(validBirthday(0, 1)).toBe(false);
    expect(dayInput('1a23')).toBe('12');
    const s = sortBirthdays([
      { name: 'Dad', day: 2, month: 4 }, { name: 'Sam', day: 17, month: 3 }, { name: 'Lotte', day: 16, month: 3 },
    ]);
    expect(s.map((b) => b.name)).toEqual(['Lotte', 'Sam', 'Dad']);
  });
  it('29 February shows on 28 February in a non-leap year', () => {
    expect(birthdayFallsOn(29, 2, '2027-02-28')).toBe(true);
    expect(birthdayFallsOn(29, 2, '2028-02-28')).toBe(false);
    expect(birthdayFallsOn(29, 2, '2028-02-29')).toBe(true);
    expect(birthdayFallsOn(5, 12, '2026-12-05')).toBe(true);
  });
});

describe('past weeks', () => {
  it('colours by the on-schedule rule', () => {
    expect(scoreColour(0, 0)).toBe('green');
    expect(scoreColour(21, 29)).toBe('green');
    expect(scoreColour(15, 29)).toBe('orange');
    expect(scoreColour(10, 29)).toBe('red');
  });
  it('lists finished weeks newest first, with ISO numbers and month by Thursday', () => {
    expect(pastWeekStarts('2026-11-18', '2026-12-05')).toEqual(['2026-11-23', '2026-11-16']);
    expect(pastWeekStarts('2026-12-01', '2026-12-05')).toEqual([]);
    expect(isoWeekNumber('2027-03-15')).toBe(11);
    expect(isoWeekNumber('2026-12-31')).toBe(53);
    expect(weekRangeText('2027-03-15')).toBe('15 – 21 March');
    expect(weekRangeText('2027-03-29')).toBe('29 March – 4 April');
    expect(weekMonthLabel('2027-03-29')).toBe('April 2027');
  });
});

describe('repeating tasks list', () => {
  it('shows only rules still running', () => {
    const r = { ...newRule(ruleForUnit('month', '2026-12-01'), 'Send invoice', '2026-12-01') };
    expect(ruleIsActive(r, '2026-12-05')).toBe(true);
    expect(ruleIsActive({ ...r, ended_on: '2026-12-04' }, '2026-12-05')).toBe(false);
    expect(ruleIsActive({ ...r, ends_type: 'after_count', count: 1 }, '2026-12-05')).toBe(false);
  });
});

describe('birthday boxes and "×" (owner change, 5 Dec 2026)', () => {
  const lotte = { id: 'b1', name: 'Lotte', day: 5, month: 12 };
  const anna = { id: 'b2', name: 'Anna', day: 5, month: 12 };
  const tom = { id: 'b3', name: 'Tom', day: 6, month: 12 };
  const leap = { id: 'b4', name: 'Mila', day: 29, month: 2 };
  const all = [lotte, anna, tom, leap];

  it('gives one box per birthday on the day, sorted by name', () => {
    expect(birthdaysToShow(all, [], '2026-12-05').map((b) => b.name)).toEqual(['Anna', 'Lotte']);
    expect(birthdaysToShow(all, [], '2026-12-07')).toEqual([]);
  });

  it('a closed box is gone for that date only, the other box stays', () => {
    const dismissed = [{ birthday_id: 'b1', date: '2026-12-05' }];
    expect(birthdaysToShow(all, dismissed, '2026-12-05').map((b) => b.name)).toEqual(['Anna']);
  });

  it('a close does not carry to another birthday on another day', () => {
    const dismissed = [{ birthday_id: 'b1', date: '2026-12-05' }];
    expect(birthdaysToShow(all, dismissed, '2026-12-06').map((b) => b.name)).toEqual(['Tom']);
  });

  it('shows again next year', () => {
    const dismissed = [{ birthday_id: 'b1', date: '2026-12-05' }];
    expect(birthdaysToShow(all, dismissed, '2027-12-05').map((b) => b.name)).toEqual(['Anna', 'Lotte']);
  });

  it('29 February closed on 28 February in a non-leap year, back on 29 February in a leap year', () => {
    const dismissed = [{ birthday_id: 'b4', date: '2027-02-28' }];
    expect(birthdaysToShow(all, [], '2027-02-28').map((b) => b.name)).toEqual(['Mila']);
    expect(birthdaysToShow(all, dismissed, '2027-02-28')).toEqual([]);
    expect(birthdaysToShow(all, dismissed, '2028-02-29').map((b) => b.name)).toEqual(['Mila']);
  });

  it('VoiceOver label on the ×', () => {
    expect(closeBirthdayLabel('Lotte')).toBe('Close Lotte’s birthday');
  });
});
