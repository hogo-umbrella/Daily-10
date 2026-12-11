import { formatDayMonth, shiftMonth } from '../dates';
import { applyPatch, canMoveToDay, moveMessage, planMove, undoPatch } from '../tasks';
import { habitRhythmText } from '../habits';
import type { Task } from '../types';

const task = (over: Partial<Task> = {}): Task => ({
  id: 't1', text: 'Call the bank', list: 'day', date: '2027-03-16', position: 3, is_highlight: true,
  done: false, done_at: null, came_from_date: null, habit_id: null, choice_text: null, skipped: false,
  repeat_rule_id: null, occurrence_date: null, project_step_id: null, deleted_at: null, ...over,
});

describe('moving a task', () => {
  const ctx = { today: '2027-03-16', endPosition: 7 };

  it('Tomorrow is the day after the day the task is on', () => {
    expect(planMove(task({ date: '2027-03-20' }), 'tomorrow', ctx)).toMatchObject({ list: 'day', date: '2027-03-21' });
  });

  it('Tomorrow from a list is the day after today', () => {
    expect(planMove(task({ list: 'next', date: null }), 'tomorrow', ctx).date).toBe('2027-03-17');
  });

  it('To today lands on today, last', () => {
    expect(planMove(task({ list: 'someday', date: null }), 'today', ctx)).toMatchObject({
      list: 'day', date: '2027-03-16', position: 7,
    });
  });

  it('Next and Someday by hand carry no "from" label', () => {
    expect(planMove(task({ came_from_date: '2027-03-10' }), 'next', ctx)).toMatchObject({
      list: 'next', date: null, came_from_date: null,
    });
    expect(planMove(task(), 'someday', ctx)).toMatchObject({ list: 'someday', date: null });
  });

  it('the highlight never travels with the task', () => {
    for (const t of ['today', 'tomorrow', 'next', 'someday'] as const) {
      expect(planMove(task(), t, ctx).is_highlight).toBe(false);
    }
  });

  it('messages say where it went', () => {
    expect(moveMessage('Call the bank', 'tomorrow', '2027-03-17')).toBe('Call the bank moved to Wed 17');
    expect(moveMessage('X', 'next', null)).toBe('X moved to Next');
  });
});

describe('Undo restores exactly the previous state', () => {
  it('after a move', () => {
    const before = task();
    const patch = planMove(before, 'someday', { today: '2027-03-16', endPosition: 2 });
    const after = applyPatch(before, patch);
    expect(after).not.toEqual(before);
    expect(applyPatch(after, undoPatch(before, patch))).toEqual(before);
  });

  it('after a delete', () => {
    const before = task({ deleted_at: null });
    const patch = { deleted_at: '2027-03-16T10:00:00Z' };
    const after = applyPatch(before, patch);
    expect(applyPatch(after, undoPatch(before, patch))).toEqual(before);
  });

  it('after Not today on a habit line', () => {
    const before = task({ habit_id: 'h', done: true, skipped: false });
    const patch = { skipped: true };
    expect(applyPatch(applyPatch(before, patch), undoPatch(before, patch))).toEqual(before);
  });

  it('does not change the original task object', () => {
    const before = task();
    const copy = { ...before };
    applyPatch(before, planMove(before, 'next', { today: '2027-03-16', endPosition: 0 }));
    expect(before).toEqual(copy);
  });
});

describe('habit rhythm text', () => {
  it('describes each rhythm', () => {
    expect(habitRhythmText({ rhythm_type: 'daily', times_per_week: null, weekdays: [] })).toBe('Every day');
    expect(habitRhythmText({ rhythm_type: 'times_per_week', times_per_week: 3, weekdays: [] })).toBe('3 times a week');
    expect(habitRhythmText({ rhythm_type: 'set_days', times_per_week: null, weekdays: [5, 1, 2, 3, 4] })).toBe('Weekdays');
    expect(habitRhythmText({ rhythm_type: 'set_days', times_per_week: null, weekdays: [1, 4] })).toBe('Mon, Thu');
  });
});

describe('move to a date (feedback 1, item 5)', () => {
  it('puts the task on the picked day, last, without highlight or "from" label', () => {
    const before = { ...task({ came_from_date: '2026-12-01' }), is_highlight: true };
    expect(planMove(before, 'date', { today: '2026-12-11', endPosition: 4, date: '2026-12-15' })).toMatchObject({
      list: 'day', date: '2026-12-15', position: 4, is_highlight: false, came_from_date: null,
    });
  });

  it('the toast names the day', () => {
    expect(moveMessage('X', 'date', '2026-12-15')).toBe('Moved to Tue 15 Dec');
    expect(formatDayMonth('2027-01-01')).toBe('Fri 1 Jan');
  });

  it('past days and the current day cannot be picked; today can, unless the task is on today', () => {
    expect(canMoveToDay('2026-12-10', '2026-12-11', '2026-12-14')).toBe(false);
    expect(canMoveToDay('2026-12-14', '2026-12-11', '2026-12-14')).toBe(false);
    expect(canMoveToDay('2026-12-11', '2026-12-11', '2026-12-14')).toBe(true);
    expect(canMoveToDay('2026-12-11', '2026-12-11', '2026-12-11')).toBe(false);
    expect(canMoveToDay('2026-12-11', '2026-12-11', null)).toBe(true);
  });

  it('month arrows cross the year boundary', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual([2027, 1]);
    expect(shiftMonth(2027, 1, -1)).toEqual([2026, 12]);
    expect(shiftMonth(2026, 11, 2)).toEqual([2027, 1]);
  });
});
