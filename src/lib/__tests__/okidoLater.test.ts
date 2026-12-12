import { OKIDO_LIMITS } from '../okido';
import { allStepsDone, monthsBefore, oldestParked, parkedLine, projectDoneTitle, projectStandsStill, reviewClearedNow } from '../okidoLater';
import { LOCAL_ONLY_TASK_COLUMNS, outgoingChange } from '../sync';

// Local noon, as an ISO timestamp (the phone stores UTC; days are local).
const at = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toISOString();
};

describe('Okido 7: review row cleared', () => {
  it('turns on when the row goes from some tasks to none', () => {
    expect(reviewClearedNow(2, 0, false)).toBe(true);
  });
  it('stays on while the row stays empty', () => {
    expect(reviewClearedNow(0, 0, true)).toBe(true);
  });
  it('never shows when the row was empty all along', () => {
    expect(reviewClearedNow(0, 0, false)).toBe(false);
  });
  it('goes away when the row is back', () => {
    expect(reviewClearedNow(0, 1, true)).toBe(false);
    expect(reviewClearedNow(1, 1, false)).toBe(false);
  });
});

describe('Okido 13: a project standing still', () => {
  const today = '2026-12-12';
  it('shows after 21 days without a ticked step', () => {
    expect(projectStandsStill({ createdAt: at('2026-10-01'), lastTickedAt: at('2026-11-21'), openSteps: 2 }, today)).toBe(true);
  });
  it('not after 20 days', () => {
    expect(projectStandsStill({ createdAt: at('2026-10-01'), lastTickedAt: at('2026-11-22'), openSteps: 2 }, today)).toBe(false);
  });
  it('counts from the day the project was made when no step was ever ticked', () => {
    expect(projectStandsStill({ createdAt: at('2026-11-21'), lastTickedAt: null, openSteps: 3 }, today)).toBe(true);
    expect(projectStandsStill({ createdAt: at('2026-12-01'), lastTickedAt: null, openSteps: 3 }, today)).toBe(false);
  });
  it('says nothing without open steps', () => {
    expect(projectStandsStill({ createdAt: at('2026-01-01'), lastTickedAt: null, openSteps: 0 }, today)).toBe(false);
  });
});

describe('Okido 14: parked in Someday', () => {
  it('goes back six calendar months, also from the 31st', () => {
    expect(monthsBefore('2026-12-12', 6)).toBe('2026-06-12');
    expect(monthsBefore('2026-08-31', 6)).toBe('2026-02-28');
    expect(monthsBefore('2026-03-15', 6)).toBe('2025-09-15');
  });

  const today = '2026-12-12';
  it('picks the oldest task, only from six months on', () => {
    const tasks = [
      { id: 'a', text: 'Photo book', someday_since: at('2026-10-02') },
      { id: 'b', text: 'Learn to sail', someday_since: at('2026-06-03') },
      { id: 'c', text: 'Lamp', someday_since: null },
    ];
    expect(oldestParked(tasks, today)?.id).toBe('b');
    expect(oldestParked([tasks[0], tasks[2]], today)).toBeNull();
  });
  it('counts exactly six months as parked', () => {
    expect(oldestParked([{ id: 'a', text: 'A', someday_since: at('2026-06-12') }], today)?.id).toBe('a');
    expect(oldestParked([{ id: 'a', text: 'A', someday_since: at('2026-06-13') }], today)).toBeNull();
  });
  it('writes the month and keeps the line within 32 characters', () => {
    expect(parkedLine('Sail', at('2026-06-03'))).toBe('Sail, parked since June.');
    const long = parkedLine('Learn to sail on the IJsselmeer', at('2026-06-03'));
    expect(long.length).toBeLessThanOrEqual(OKIDO_LIMITS.withAction);
    expect(long.endsWith('…, parked since June.')).toBe(true);
  });
});

describe('phone-only task columns', () => {
  it('are never sent to the server', () => {
    const row = { id: 't', text: 'A', list: 'someday', someday_since: 'x', tomorrow_moves: 3 };
    const sent = outgoingChange('task', 't', row, 'now');
    for (const c of LOCAL_ONLY_TASK_COLUMNS) expect(sent).not.toHaveProperty(c);
    expect(sent).toMatchObject({ id: 't', text: 'A', list: 'someday', table: 'task' });
  });
});

describe('item 8: a finished project', () => {
  it('is finished only when every step is ticked', () => {
    expect(allStepsDone([])).toBe(false);
    expect(allStepsDone([{ done: true }, { done: false }])).toBe(false);
    expect(allStepsDone([{ done: true }, { done: true }])).toBe(true);
  });
  it('says how many steps are done, in words', () => {
    expect(projectDoneTitle(7)).toBe('All seven steps done.');
    expect(projectDoneTitle(1)).toBe('The step is done.');
  });
});
