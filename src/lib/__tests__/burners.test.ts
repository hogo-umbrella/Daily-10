import {
  frontsTitle,
  applyBurnerMove,
  applyPlan,
  backBurner,
  bringForwardPlan,
  chooseNextSubtitle,
  finishedTexts,
  frontOf,
  frontProjects,
  hasTwoFronts,
  makeNextOrder,
  moveInOrder,
  movedLineShows,
  movesToBack,
  nextTodo,
  nudgeLine,
  pathDayLabel,
  progressLine,
  reviewBurnerAsks,
  reviewSwapOptions,
  shelfCount,
  stepsBackLine,
  swapNote,
  todoA11yLabel,
  type BurnerProject,
} from '../burners';
import { pickTodayOkido, type TodayFacts } from '../okidoToday';

const BEFORE = '2026-12-01T10:00:00.000Z';
const AFTER = '2026-12-20T10:00:00.000Z';

const p = (id: string, status: BurnerProject['status'], updated_at = BEFORE, created_at = BEFORE): BurnerProject => ({
  id,
  status,
  updated_at,
  created_at,
});

describe('one front burner', () => {
  it('the front burner is the active project; parked ones are the back burner', () => {
    const all = [p('a', 'parked', BEFORE, '1'), p('b', 'active'), p('c', 'parked', BEFORE, '0'), p('d', 'done')];
    expect(frontOf(all)?.id).toBe('b');
    expect(backBurner(all).map((x) => x.id)).toEqual(['c', 'a']);
    expect(hasTwoFronts(all)).toBe(false);
  });

  it('no front burner', () => {
    expect(frontOf([p('a', 'parked')])).toBeNull();
  });

  it('two in front (an older build): detected, and the latest change shows until the owner chooses', () => {
    const all = [p('a', 'active', BEFORE), p('b', 'active', AFTER), p('c', 'parked')];
    expect(hasTwoFronts(all)).toBe(true);
    expect(frontProjects(all).map((x) => x.id)).toEqual(['b', 'a']);
    expect(frontOf(all)?.id).toBe('b');
  });

  it('bringing one forward parks every other front burner (swap), so there is one again', () => {
    const all = [p('a', 'active'), p('b', 'parked'), p('c', 'parked')];
    const plan = bringForwardPlan(all, 'b');
    expect(plan).toEqual([
      { id: 'a', status: 'parked' },
      { id: 'b', status: 'active' },
    ]);
    const after = applyPlan(all, plan);
    expect(frontProjects(after).map((x) => x.id)).toEqual(['b']);
  });

  it('keeping one of two fronts parks the other', () => {
    const all = [p('a', 'active'), p('b', 'active')];
    expect(bringForwardPlan(all, 'a')).toEqual([{ id: 'b', status: 'parked' }]);
  });

  it('starting with an empty front burner only brings that one forward', () => {
    expect(bringForwardPlan([p('a', 'parked'), p('b', 'parked')], 'a')).toEqual([{ id: 'a', status: 'active' }]);
  });

  it('a closed or unknown project cannot come forward; the front burner itself changes nothing', () => {
    expect(bringForwardPlan([p('a', 'done')], 'a')).toEqual([]);
    expect(bringForwardPlan([p('a', 'active')], 'x')).toEqual([]);
    expect(bringForwardPlan([p('a', 'active')], 'a')).toEqual([]);
  });
});

describe('the one-time move (migration 11)', () => {
  it('moves every active project last changed before the cut-off to the back burner', () => {
    const all = [p('a', 'active', BEFORE), p('b', 'parked', BEFORE), p('c', 'done', BEFORE)];
    const after = applyBurnerMove(all);
    expect(after.map((x) => x.status)).toEqual(['parked', 'parked', 'done']);
    // Only the moved row changes: its own time plus one millisecond, not "now".
    expect(Date.parse(after[0].updated_at)).toBe(Date.parse(BEFORE) + 1);
    expect(after[1].updated_at).toBe(BEFORE);
  });

  it('leaves a front burner chosen after the cut-off alone (a late-updating device cannot undo it)', () => {
    expect(movesToBack(p('a', 'active', AFTER))).toBe(false);
    expect(applyBurnerMove([p('a', 'active', AFTER)])[0].status).toBe('active');
  });

  it('is idempotent: running it twice gives the same rows', () => {
    const all = [p('a', 'active', BEFORE), p('b', 'active', AFTER), p('c', 'parked')];
    const once = applyBurnerMove(all);
    expect(applyBurnerMove(once)).toEqual(once);
  });

  it('a moved row loses to any later real choice under last-write-wins', () => {
    const moved = applyBurnerMove([p('a', 'active', BEFORE)])[0];
    const chosenElsewhere = p('a', 'active', AFTER);
    // The server and every device keep the newer row (updated_at compared as text).
    expect(chosenElsewhere.updated_at > moved.updated_at).toBe(true);
  });
});

const steps = [
  { id: 'a', done: true, position: 0, text: 'Measure the bathroom' },
  { id: 'b', done: true, position: 1, text: 'Clear out the old tiles' },
  { id: 'c', done: false, position: 2, text: 'Get three quotes' },
  { id: 'd', done: false, position: 3, text: 'Choose tiles and fittings' },
  { id: 'e', done: false, position: 4, text: 'Book the plumber' },
  { id: 'f', done: false, position: 5, text: 'Order the sink and tap' },
  { id: 'g', done: false, position: 6, text: 'Paint the hallway' },
];

describe('the path', () => {
  it('the line under the title', () => {
    expect(progressLine(steps)).toBe('2 of 7 done · next: Get three quotes');
    expect(progressLine(steps.map((s) => ({ ...s, done: true })))).toBe('7 of 7 done');
    expect(progressLine([])).toBe('No to-dos yet');
  });

  it('"next" is the first open to-do in the owner’s order, not a fixed number', () => {
    expect(nextTodo(steps)?.id).toBe('c');
    const moved = steps.map((s) => (s.id === 'f' ? { ...s, position: 1.5 } : s));
    expect(nextTodo(moved)?.id).toBe('f');
  });

  it('there is no ten-to-do limit', () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ id: `s${i}`, done: false, position: i, text: `To-do ${i}` }));
    expect(progressLine(many)).toBe('0 of 25 done · next: To-do 0');
  });

  it('Make it next moves the to-do to the first open place', () => {
    expect(makeNextOrder(steps, 'f')).toEqual(['a', 'b', 'f', 'c', 'd', 'e', 'g']);
    // Already next, or done: the order stays.
    expect(makeNextOrder(steps, 'c')).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(makeNextOrder(steps, 'a')).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  });

  it('Make it next when everything before is done, or with a shuffled array', () => {
    expect(makeNextOrder([...steps].reverse(), 'g')).toEqual(['a', 'b', 'g', 'c', 'd', 'e', 'f']);
  });

  it('Move up and Move down move one place and stop at the ends', () => {
    const ids = ['a', 'b', 'c'];
    expect(moveInOrder(ids, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveInOrder(ids, 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveInOrder(ids, 'a', -1)).toBe(ids);
    expect(moveInOrder(ids, 'c', 1)).toBe(ids);
  });

  it('the day on the right: today, a weekday this week, a date further out, nothing for a passed day', () => {
    const today = '2026-12-15'; // a Tuesday
    expect(pathDayLabel('2026-12-15', today)).toBe('today');
    expect(pathDayLabel('2026-12-17', today)).toBe('Thu');
    expect(pathDayLabel('2026-12-24', today)).toBe('Thu 24');
    expect(pathDayLabel('2026-12-14', today)).toBeNull();
    expect(pathDayLabel(null, today)).toBeNull();
  });

  it('VoiceOver reads the place, as numbers are not drawn', () => {
    expect(todoA11yLabel('Get three quotes', 2, 7, { done: false, isNext: true, day: 'today' })).toBe(
      'Get three quotes, to-do 3 of 7, next, today',
    );
    expect(todoA11yLabel('Measure', 0, 7, { done: true, isNext: false, day: null })).toBe('Measure, to-do 1 of 7, done');
  });
});

describe('words', () => {
  it('shelf, swap, steps back, finished, choose next', () => {
    expect(shelfCount(4)).toBe('4 projects');
    expect(shelfCount(1)).toBe('1 project');
    expect(swapNote('Renovation')).toBe('Swap puts Renovation on the back burner. Its to-dos are kept for when it comes back.');
    expect(stepsBackLine(5)).toBe('Its 5 steps are back as to-dos.');
    expect(stepsBackLine(1)).toBe('Its step is back as a to-do.');
    expect(stepsBackLine(0)).toBeNull();
    expect(finishedTexts('Renovation', 7)).toEqual({ title: 'Renovation is done.', subtext: 'Seven to-dos, all ticked.' });
    expect(chooseNextSubtitle('Renovation')).toBe('Renovation is closed. Which one comes forward?');
  });
});

describe('Okido on Today: the nudge', () => {
  const base = { isToday: true, front: 'Renovation', openTodos: 3, linkedOnToday: false, hiddenToday: false };

  it('shows when the front burner has open to-dos and none is on today', () => {
    expect(nudgeLine(base)).toBe('Renovation isn’t on today.');
  });

  it('not on another day, without a front burner or open to-dos, with one on today, or after ×', () => {
    expect(nudgeLine({ ...base, isToday: false })).toBeNull();
    expect(nudgeLine({ ...base, front: null })).toBeNull();
    expect(nudgeLine({ ...base, openTodos: 0 })).toBeNull();
    expect(nudgeLine({ ...base, linkedOnToday: true })).toBeNull();
    expect(nudgeLine({ ...base, hiddenToday: true })).toBeNull();
  });

  it('a long name is shortened with … so the line never wraps', () => {
    const l = nudgeLine({ ...base, front: 'Renovation of the whole upstairs bathroom' }) as string;
    expect(l.length).toBeLessThanOrEqual(28);
    expect(l).toMatch(/… isn’t on today\.$/);
  });

  it('the one-time line shows on the first day only, and goes after Choose or a front burner', () => {
    const f = { movedCount: 3, firstShownDay: null, chosen: false, today: '2026-12-15', isToday: true, hasFront: false };
    expect(movedLineShows(f)).toBe(true);
    expect(movedLineShows({ ...f, firstShownDay: '2026-12-15' })).toBe(true);
    expect(movedLineShows({ ...f, firstShownDay: '2026-12-14' })).toBe(false);
    expect(movedLineShows({ ...f, chosen: true })).toBe(false);
    expect(movedLineShows({ ...f, hasFront: true })).toBe(false);
    expect(movedLineShows({ ...f, movedCount: 0 })).toBe(false);
    expect(movedLineShows({ ...f, isToday: false })).toBe(false);
  });

  const facts: TodayFacts = {
    isToday: true,
    lines: [{ done: false, isHabit: false, highlight: true }],
    maxLines: 10,
    yesterdayHighlightOpen: false,
    syncFailed: false,
    claudeAdded: 0,
    daysSincePreviousOpen: null,
    nextCount: 0,
    nextSeenToday: false,
    daysSinceInstall: null,
  };

  it('the nudge has the lowest priority: after "No highlight yet"', () => {
    const nudge = 'Renovation isn’t on today.';
    expect(pickTodayOkido({ ...facts, frontBurnerNudge: nudge })).toMatchObject({ kind: 'line', line: { id: 'fb', text: nudge } });
    const noHighlight = { ...facts, lines: [{ done: false, isHabit: false, highlight: false }], frontBurnerNudge: nudge };
    expect(pickTodayOkido(noHighlight)).toMatchObject({ kind: 'line', line: { id: '1' } });
  });

  it('the one-time line comes before "No highlight yet"', () => {
    const noHighlight = { ...facts, lines: [{ done: false, isHabit: false, highlight: false }], projectsMoved: true };
    expect(pickTodayOkido(noHighlight)).toMatchObject({ kind: 'line', line: { id: 'moved', text: 'Projects are on the back burner.' } });
  });
});

describe('weekly review: "Is this still your front burner?"', () => {
  it('asks about the one front burner', () => {
    const ps = [p('a', 'parked', BEFORE, '1'), p('f', 'active'), p('b', 'parked', BEFORE, '2'), p('d', 'done')];
    expect(reviewBurnerAsks(ps)?.id).toBe('f');
  });
  it('skips with no front burner, and with two in front (settled on Later › Projects)', () => {
    expect(reviewBurnerAsks([p('a', 'parked'), p('d', 'done')])).toBeNull();
    expect(reviewBurnerAsks([])).toBeNull();
    expect(reviewBurnerAsks([p('a', 'active'), p('b', 'active', AFTER)])).toBeNull();
  });
  it('Swap… offers the back burner, oldest first; Swap = bring that one forward, the front goes back', () => {
    const ps = [p('b', 'parked', BEFORE, '2'), p('f', 'active'), p('a', 'parked', BEFORE, '1'), p('d', 'done')];
    expect(reviewSwapOptions(ps).map((x) => x.id)).toEqual(['a', 'b']);
    const after = applyPlan(ps, bringForwardPlan(ps, 'b'));
    expect(frontProjects(after).map((x) => x.id)).toEqual(['b']);
    expect(after.find((x) => x.id === 'f')?.status).toBe('parked');
  });
});

it('says how many projects are in front', () => {
  expect(frontsTitle(2)).toBe('Two projects are in front.');
  expect(frontsTitle(3)).toBe('Three projects are in front.');
});
