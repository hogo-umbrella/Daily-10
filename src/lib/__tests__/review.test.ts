import {
  dayButtonDate,
  habitReview,
  reviewBar,
  reviewMoment,
  reviewRangeText,
  reviewWeekFor,
  tasksForReview,
  wasOnText,
  weekScore,
  type ReviewHabit,
  type ReviewLine,
} from '../review';
import type { ReviewSetting } from '../reminders';
import type { Task } from '../types';

// 2027 calendar: Mon 15 March … Sun 21 March, Mon 22 March … Sun 28 March.
const at = (key: string, hh: number, mm = 0) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
};
const SUNDAY_10: ReviewSetting = { remind_me: true, weekday: 7, time: '10:00' };
const none = { bars: [], reviewed: new Set<string>() };

describe('review bar timing', () => {
  it('the moment is the set day and time of the week', () => {
    expect(reviewMoment('2027-03-15', SUNDAY_10)).toEqual(at('2027-03-21', 10));
    expect(reviewMoment('2027-03-15', { weekday: 3, time: '18:30' })).toEqual(at('2027-03-17', 18, 30));
  });

  it('does not appear before the set time on the review day', () => {
    expect(reviewBar(at('2027-03-21', 9, 59), SUNDAY_10, none)).toBeNull();
    expect(reviewBar(at('2027-03-20', 12), SUNDAY_10, none)).toBeNull();
  });

  it('appears at the set day and time with "This week is ready to review"', () => {
    const bar = reviewBar(at('2027-03-21', 10), SUNDAY_10, none);
    expect(bar).not.toBeNull();
    expect(bar!.weekStart).toBe('2027-03-15');
    expect(bar!.text).toBe('This week is ready to review');
    expect(bar!.appearedAt).toEqual(at('2027-03-21', 10));
    expect(reviewBar(at('2027-03-21', 23, 59), SUNDAY_10, none)!.text).toBe('This week is ready to review');
  });

  it('says "Last week is ready to review" from Monday', () => {
    const mon = reviewBar(at('2027-03-22', 0, 1), SUNDAY_10, none);
    expect(mon!.weekStart).toBe('2027-03-15');
    expect(mon!.text).toBe('Last week is ready to review');
    expect(reviewBar(at('2027-03-23', 9, 59), SUNDAY_10, none)!.text).toBe('Last week is ready to review');
  });

  it('removes itself two days after it appeared (Tuesday 10:00)', () => {
    const bar = reviewBar(at('2027-03-22', 8), SUNDAY_10, none);
    expect(bar!.removeAt).toEqual(at('2027-03-23', 10));
    expect(reviewBar(at('2027-03-23', 10), SUNDAY_10, none)).toBeNull();
    expect(reviewBar(at('2027-03-25', 12), SUNDAY_10, none)).toBeNull();
  });

  it('a swipe (either way) removes it for that week only', () => {
    const swiped = { bars: [{ week_start: '2027-03-15', shown_at: null, dismissed_at: '2027-03-21T10:05:00Z' }], reviewed: new Set<string>() };
    expect(reviewBar(at('2027-03-21', 11), SUNDAY_10, swiped)).toBeNull();
    expect(reviewBar(at('2027-03-22', 8), SUNDAY_10, swiped)).toBeNull();
    // The next week has its own bar.
    expect(reviewBar(at('2027-03-28', 10), SUNDAY_10, swiped)!.weekStart).toBe('2027-03-22');
  });

  it('shows nothing when Remind me is off', () => {
    const off = { ...SUNDAY_10, remind_me: false };
    expect(reviewBar(at('2027-03-21', 10), off, none)).toBeNull();
    expect(reviewBar(at('2027-03-22', 8), off, none)).toBeNull();
  });

  it('shows nothing for a week that is already reviewed', () => {
    expect(reviewBar(at('2027-03-21', 12), SUNDAY_10, { bars: [], reviewed: new Set(['2027-03-15']) })).toBeNull();
  });

  it('follows another day and time', () => {
    const wed = { remind_me: true, weekday: 3, time: '18:00' };
    expect(reviewBar(at('2027-03-17', 17, 59), wed, none)).toBeNull();
    expect(reviewBar(at('2027-03-17', 18), wed, none)!.text).toBe('This week is ready to review');
    // Still the same week two days later, until Friday 18:00.
    expect(reviewBar(at('2027-03-19', 17, 59), wed, none)!.text).toBe('This week is ready to review');
    expect(reviewBar(at('2027-03-19', 18), wed, none)).toBeNull();
  });

  it('a Saturday review shows "Last week" on Monday until it ends', () => {
    const sat = { remind_me: true, weekday: 6, time: '09:00' };
    expect(reviewBar(at('2027-03-22', 8, 59), sat, none)!.text).toBe('Last week is ready to review');
    expect(reviewBar(at('2027-03-22', 9), sat, none)).toBeNull();
  });
});

describe('which week the Menu opens', () => {
  it('this week on or after the review day, otherwise last week', () => {
    expect(reviewWeekFor('2027-03-21', 7)).toBe('2027-03-15'); // Sunday: this week
    expect(reviewWeekFor('2027-03-22', 7)).toBe('2027-03-15'); // Monday: last week
    expect(reviewWeekFor('2027-03-20', 7)).toBe('2027-03-08'); // Saturday: the week before
    expect(reviewWeekFor('2027-03-17', 3)).toBe('2027-03-15'); // Wednesday review on Wednesday
  });
});

const task = (over: Partial<Task>): Task => ({
  id: 'x', text: 't', list: 'next', date: null, position: 0, is_highlight: false, done: false, done_at: null,
  came_from_date: null, habit_id: null, choice_text: null, skipped: false, repeat_rule_id: null,
  occurrence_date: null, project_step_id: null, deleted_at: null, ...over,
});

describe('which tasks are in the review', () => {
  const monday = '2027-03-15';
  const tasks: Task[] = [
    task({ id: 'thu', came_from_date: '2027-03-18', position: 1 }),
    task({ id: 'wed', came_from_date: '2027-03-17', position: 5 }),
    task({ id: 'wed2', came_from_date: '2027-03-17', position: 6 }),
    task({ id: 'before', came_from_date: '2027-03-14' }),
    task({ id: 'after', came_from_date: '2027-03-22' }),
    task({ id: 'byhand', came_from_date: null }),
    task({ id: 'done', came_from_date: '2027-03-16', done: true }),
    task({ id: 'deleted', came_from_date: '2027-03-16', deleted_at: '2027-03-19T10:00:00Z' }),
    task({ id: 'onday', list: 'day', date: '2027-03-24', came_from_date: '2027-03-16' }),
    task({ id: 'someday', list: 'someday', came_from_date: '2027-03-16' }),
    task({ id: 'sun', came_from_date: '2027-03-21', position: 0 }),
  ];
  it('open tasks on Next from the reviewed week, oldest first; tasks already on a day are left out', () => {
    expect(tasksForReview(tasks, monday).map((t) => t.id)).toEqual(['wed', 'wed2', 'thu', 'sun']);
  });
  it('"Was on Wednesday"', () => {
    expect(wasOnText('2027-03-17')).toBe('Was on Wednesday');
  });
});

describe('day buttons', () => {
  it('each weekday is the next such day from today (today included)', () => {
    // Reviewing on Sunday 21 March.
    expect(dayButtonDate('2027-03-21', 7)).toBe('2027-03-21');
    expect(dayButtonDate('2027-03-21', 1)).toBe('2027-03-22');
    expect(dayButtonDate('2027-03-21', 3)).toBe('2027-03-24');
    // Reviewing last week on Tuesday 23 March.
    expect(dayButtonDate('2027-03-23', 3)).toBe('2027-03-24');
    expect(dayButtonDate('2027-03-23', 1)).toBe('2027-03-29');
  });
});

describe('habit review dates', () => {
  it('reads "15 to 21 March", across months both months', () => {
    expect(reviewRangeText('2027-03-15')).toBe('15 to 21 March');
    expect(reviewRangeText('2027-03-29')).toBe('29 March to 4 April');
  });
});

// Habit review rows: lines of the reviewed week (Mon 15 … Sun 21 March).
const daily: ReviewHabit = { id: 'w', name: '7-minute workout', rhythm_type: 'daily', times_per_week: null };
const sport: ReviewHabit = { id: 's', name: 'Sport', rhythm_type: 'times_per_week', times_per_week: 3 };
const line = (habit: string, day: number, state: 'done' | 'open' | 'skipped'): ReviewLine => ({
  habit_id: habit,
  date: `2027-03-${String(14 + day).padStart(2, '0')}`,
  done: state === 'done',
  skipped: state === 'skipped',
});

describe('habit review numbers', () => {
  const monday = '2027-03-15';
  const after = '2027-03-22'; // reviewing last week on Monday: the whole week has passed

  it('daily: filled for done, ring for missed, "6/7"', () => {
    const lines = [1, 2, 3, 4, 5, 6, 7].map((d) => line('w', d, d === 3 ? 'open' : 'done'));
    const [row] = habitReview([daily], lines, monday, after);
    expect(row.days).toEqual(['done', 'done', 'missed', 'done', 'done', 'done', 'done']);
    expect(row.done).toBe(6);
    expect(row.planned).toBe(7);
    expect(row.colour).toBe('green');
  });

  it('"Not today" days are faint and not counted (5/5)', () => {
    const lines = [1, 2, 3, 4, 5, 6, 7].map((d) => line('w', d, d >= 6 ? 'skipped' : 'done'));
    const [row] = habitReview([daily], lines, monday, after);
    expect(row.days).toEqual(['done', 'done', 'done', 'done', 'done', 'none', 'none']);
    expect(`${row.done}/${row.planned}`).toBe('5/5');
  });

  it('only the days a habit was active count (added on Thursday: 3/4)', () => {
    const lines = [4, 5, 6, 7].map((d) => line('w', d, d === 5 ? 'open' : 'done'));
    const [row] = habitReview([daily], lines, monday, after);
    expect(row.days).toEqual(['none', 'none', 'none', 'done', 'missed', 'done', 'done']);
    expect(`${row.done}/${row.planned}`).toBe('3/4');
  });

  it('paused mid-week: the paused days do not count', () => {
    const lines = [1, 2, 3].map((d) => line('w', d, 'done'));
    const [row] = habitReview([daily], lines, monday, after);
    expect(`${row.done}/${row.planned}`).toBe('3/3');
  });

  it('times a week: against its own goal, missed only when the goal could no longer be reached', () => {
    // On the card each day until the count is reached; done Tuesday and Thursday.
    const lines = [1, 2, 3, 4, 5, 6, 7].map((d) => line('s', d, d === 2 || d === 4 ? 'done' : 'open'));
    const [row] = habitReview([sport], lines, monday, after);
    expect(row.days).toEqual(['none', 'done', 'none', 'done', 'none', 'none', 'missed']);
    expect(`${row.done}/${row.planned}`).toBe('2/3');
    expect(row.colour).toBe('orange');
  });

  it('times a week: goal reached, the line left the card; still counts the whole week (3/3)', () => {
    const lines = [line('s', 1, 'done'), line('s', 2, 'done'), line('s', 3, 'done')];
    const [row] = habitReview([sport], lines, monday, after);
    expect(row.days).toEqual(['done', 'done', 'done', 'none', 'none', 'none', 'none']);
    expect(`${row.done}/${row.planned}`).toBe('3/3');
  });

  it('times a week added on Friday: goal × active days ÷ 7, rounded down', () => {
    const lines = [5, 6, 7].map((d) => line('s', d, d === 6 ? 'done' : 'open'));
    const [row] = habitReview([sport], lines, monday, after);
    expect(row.planned).toBe(1); // 3 × 3 ÷ 7 = 1.28
    expect(row.done).toBe(1);
  });

  it('on the review day itself, today\'s open line is not counted yet', () => {
    const lines = [1, 2, 3, 4, 5, 6, 7].map((d) => line('w', d, d === 7 ? 'open' : 'done'));
    const [row] = habitReview([daily], lines, monday, '2027-03-21');
    expect(row.days[6]).toBe('none');
    expect(`${row.done}/${row.planned}`).toBe('6/6');
  });

  it('red under 50%', () => {
    const lines = [1, 2, 3, 4, 5, 6, 7].map((d) => line('w', d, d === 1 || d === 7 ? 'done' : 'open'));
    expect(habitReview([daily], lines, monday, after)[0].colour).toBe('red');
  });

  it('habits without a line that week are left out', () => {
    expect(habitReview([daily, sport], [line('w', 1, 'done')], monday, after).map((r) => r.habitId)).toEqual(['w']);
  });
});

describe('week score and colour', () => {
  it('habit lines done ÷ planned over the week; colour by the on-schedule rule', () => {
    // The design's week: 6/7, 2/3, 5/5, 4/7, 2/7 = 19 of 29 → 0.655 → orange.
    const rows = [
      { done: 6, planned: 7 },
      { done: 2, planned: 3 },
      { done: 5, planned: 5 },
      { done: 4, planned: 7 },
      { done: 2, planned: 7 },
    ];
    const s = weekScore(rows);
    expect(s.done).toBe(19);
    expect(s.planned).toBe(29);
    expect(s.score).toBeCloseTo(19 / 29);
    expect(s.colour).toBe('orange');
  });
  it('extra lines above a goal do not hide a missed habit', () => {
    expect(weekScore([{ done: 5, planned: 3 }, { done: 0, planned: 3 }]).score).toBe(0.5);
  });
  it('green at 70%, nothing planned is green with no score', () => {
    expect(weekScore([{ done: 7, planned: 10 }]).colour).toBe('green');
    expect(weekScore([{ done: 6, planned: 10 }]).colour).toBe('orange');
    expect(weekScore([{ done: 4, planned: 10 }]).colour).toBe('red');
    expect(weekScore([])).toEqual({ done: 0, planned: 0, score: null, colour: 'green' });
  });
});
