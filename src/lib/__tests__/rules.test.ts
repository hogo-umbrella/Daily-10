import { addDays } from '../dates';
import {
  checkHighlight,
  defaultDayOrder,
  highlightMessage,
  isDroppedWhenMissed,
  isInWeekBundle,
  moveItem,
  planMidnight,
  splitNext,
  type MidnightTask,
} from '../rules';
import type { RepeatRuleShape } from '../types';

describe('one highlight per day', () => {
  const day = [
    { id: 'a', text: 'Kitchen quote', choice_text: null, is_highlight: true, date: '2027-03-16', deleted_at: null },
    { id: 'b', text: 'Call the bank', choice_text: null, is_highlight: false, date: '2027-03-16', deleted_at: null },
  ];

  it('allows a highlight on a day without one', () => {
    expect(checkHighlight([day[1]], 'b', '2027-03-16').ok).toBe(true);
  });

  it('allows the existing highlight to stay (or be switched off)', () => {
    expect(checkHighlight(day, 'a', '2027-03-16').ok).toBe(true);
  });

  it('refuses a second highlight with the message', () => {
    const r = checkHighlight(day, 'b', '2027-03-16');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.conflict.id).toBe('a');
      expect(r.message).toBe('Tuesday already has a highlight: Kitchen quote. One highlight a day.');
    }
  });

  it('ignores a deleted highlight', () => {
    const deleted = [{ ...day[0], deleted_at: '2027-03-16T10:00:00Z' }, day[1]];
    expect(checkHighlight(deleted, 'b', '2027-03-16').ok).toBe(true);
  });

  it('names the weekday', () => {
    expect(highlightMessage('2027-03-21', 'X')).toBe('Sunday already has a highlight: X. One highlight a day.');
  });
});

describe('carry-over at midnight', () => {
  const t = (over: Partial<MidnightTask>): MidnightTask => ({
    id: 'x', list: 'day', date: '2027-03-15', done: false, habit_id: null,
    repeat_rule_id: null, deleted_at: null, skipped: false, ...over,
  });
  const rules: Record<string, RepeatRuleShape> = {
    daily: { interval: 1, unit: 'day', weekdays: [] },
    weekdays: { interval: 1, unit: 'week', weekdays: [5, 4, 3, 2, 1] },
    monthly: { interval: 1, unit: 'month', weekdays: [] },
    thursdays: { interval: 1, unit: 'week', weekdays: [4] },
  };

  const tasks: MidnightTask[] = [
    t({ id: 'open' }),
    t({ id: 'done', done: true }),
    t({ id: 'deleted', deleted_at: '2027-03-15T09:00:00Z' }),
    t({ id: 'habit', habit_id: 'h1' }),
    t({ id: 'habitDone', habit_id: 'h1', done: true }),
    t({ id: 'today', date: '2027-03-16' }),
    t({ id: 'future', date: '2027-03-20' }),
    t({ id: 'older', date: '2027-03-10' }),
    t({ id: 'next', list: 'next', date: null }),
    t({ id: 'repDaily', repeat_rule_id: 'daily' }),
    t({ id: 'repWeekdays', repeat_rule_id: 'weekdays' }),
    t({ id: 'repMonthly', repeat_rule_id: 'monthly' }),
    t({ id: 'repThu', repeat_rule_id: 'thursdays' }),
  ];

  const plan = planMidnight(tasks, '2027-03-16', (id) => rules[id]);

  it('moves unfinished ordinary tasks to Next with the day they came from', () => {
    expect(plan.toNext).toEqual(
      expect.arrayContaining([
        { id: 'open', came_from_date: '2027-03-15' },
        { id: 'older', came_from_date: '2027-03-10' },
      ]),
    );
  });

  it('leaves done, deleted, today, future and already-listed tasks alone', () => {
    const touched = [...plan.toNext.map((x) => x.id), ...plan.drop];
    for (const id of ['done', 'deleted', 'today', 'future', 'next', 'habitDone']) {
      expect(touched).not.toContain(id);
    }
  });

  it('keeps habit lines on their day as missed', () => {
    expect(plan.missedHabits).toEqual(['habit']);
    expect(plan.toNext.map((x) => x.id)).not.toContain('habit');
  });

  it('drops missed copies of every-day and every-weekday tasks; others go to Next', () => {
    expect(plan.drop.sort()).toEqual(['repDaily', 'repWeekdays']);
    expect(plan.toNext.map((x) => x.id)).toEqual(expect.arrayContaining(['repMonthly', 'repThu']));
  });

  it('every 2 days is not dropped', () => {
    expect(isDroppedWhenMissed({ interval: 2, unit: 'day', weekdays: [] })).toBe(false);
  });

  it('handles several passed days at once', () => {
    const many = [t({ id: 'a', date: '2027-03-01' }), t({ id: 'b', date: '2027-03-14' })];
    expect(planMidnight(many, '2027-03-16').toNext.map((x) => x.id)).toEqual(['a', 'b']);
  });
});

describe('the one-week bundle on Next', () => {
  const today = '2027-03-16';
  it('a task from exactly seven days ago is not bundled; eight days is', () => {
    expect(isInWeekBundle(addDays(today, -7), today)).toBe(false);
    expect(isInWeekBundle(addDays(today, -8), today)).toBe(true);
  });
  it('hand-added tasks (no day) are never bundled', () => {
    expect(isInWeekBundle(null, today)).toBe(false);
  });
  it('splits Next into the main list and the bundle', () => {
    const tasks = [
      { id: 'a', came_from_date: '2027-03-15' },
      { id: 'b', came_from_date: '2027-03-01' },
      { id: 'c', came_from_date: null },
      { id: 'd', came_from_date: '2027-02-28' },
    ];
    const { main, bundle } = splitNext(tasks, today);
    expect(main.map((x) => x.id)).toEqual(['a', 'c']);
    expect(bundle.map((x) => x.id)).toEqual(['b', 'd']);
  });
  it('works across a year boundary', () => {
    expect(isInWeekBundle('2026-12-28', '2027-01-05')).toBe(true);
    expect(isInWeekBundle('2026-12-29', '2027-01-05')).toBe(false);
  });
});

describe('order of a day', () => {
  it('default order: habits in their order, then repeating, then other tasks', () => {
    const tasks = [
      { id: 'task1', habit_id: null, repeat_rule_id: null, position: 0 },
      { id: 'rep', habit_id: null, repeat_rule_id: 'r', position: 1 },
      { id: 'h2', habit_id: 'b', repeat_rule_id: null, position: 2, habitPosition: 2 },
      { id: 'h1', habit_id: 'a', repeat_rule_id: null, position: 3, habitPosition: 1 },
      { id: 'task2', habit_id: null, repeat_rule_id: null, position: 4 },
    ];
    expect(defaultDayOrder(tasks).map((t) => t.id)).toEqual(['h1', 'h2', 'rep', 'task1', 'task2']);
  });

  it('moves an item; the others make room', () => {
    expect(moveItem(['a', 'b', 'c', 'd', 'e'], 4, 0)).toEqual(['e', 'a', 'b', 'c', 'd']);
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 0, 9)).toEqual(['b', 'c', 'a']);
  });
});
