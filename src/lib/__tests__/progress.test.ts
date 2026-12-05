import {
  bandGap,
  countTasks,
  drawBand,
  dueDaysPerWeek,
  habitStrengthAt,
  habitWeek,
  levelIndex,
  levelName,
  milestoneText,
  momentText,
  mondaysOfIsoYear,
  mondaysOfMonth,
  monthBands,
  newMilestones,
  predictedHabitLines,
  quarterOf,
  resolutionStrengthAt,
  runs,
  secondNatureWeeks,
  shouldShowMoment,
  smooth,
  strengthFactor,
  strengthTrend,
  weekMonth,
  weekSquare,
  weekTotals,
  yearBands,
  yearRadius,
  type PHabit,
  type PLine,
  type PTask,
  type WeekSquare,
} from '../progress';
import { addDays } from '../dates';

// 2027: Mon 4 January is the first day of ISO week 1; Mon 15 March … Sun 21 March.
const daily = (over: Partial<PHabit> = {}): PHabit => ({
  id: 'd',
  resolution_id: 'r',
  rhythm_type: 'daily',
  times_per_week: null,
  weekdays: [],
  active: true,
  start: '2027-01-04',
  ...over,
});
const sport = (over: Partial<PHabit> = {}): PHabit =>
  daily({ id: 's', rhythm_type: 'times_per_week', times_per_week: 3, ...over });

/** Lines for a habit from a pattern: d = done, o = open, s = "Not today", . = no line. */
function linesFrom(habitId: string, from: string, pattern: string): PLine[] {
  const out: PLine[] = [];
  [...pattern].forEach((c, i) => {
    if (c === '.') return;
    out.push({ habit_id: habitId, date: addDays(from, i), done: c === 'd', skipped: c === 's' });
  });
  return out;
}

// ---------------------------------------------------------------------------------------
describe('strength (exponential smoothing on due days)', () => {
  it('one step: strength × (1 − f) + (done ? 100 × f : 0)', () => {
    expect(smooth(0, true, 0.05)).toBeCloseTo(5);
    expect(smooth(70, true, 0.05)).toBeCloseTo(71.5);
    expect(smooth(70, false, 0.05)).toBeCloseTo(66.5);
  });

  it('f is 0.05 for a daily habit and scaled to the rhythm', () => {
    expect(strengthFactor(7)).toBeCloseTo(0.05);
    // Fewer due days → a bigger step per due day, so every rhythm moves at the same pace per week.
    expect(strengthFactor(3)).toBeGreaterThan(0.05);
    expect(1 - (1 - strengthFactor(3)) ** 3).toBeCloseTo(1 - 0.95 ** 7);
    expect(dueDaysPerWeek(daily())).toBe(7);
    expect(dueDaysPerWeek(sport())).toBe(3);
    expect(dueDaysPerWeek(daily({ rhythm_type: 'set_days', weekdays: [1, 2, 3, 4, 5] }))).toBe(5);
  });

  it('a daily habit done every day reaches about 80 after a month', () => {
    const h = daily();
    const lines = linesFrom('d', '2027-01-04', 'd'.repeat(30));
    const s = habitStrengthAt(h, lines, '2027-02-10', '2027-02-02');
    expect(s).toBeGreaterThan(77);
    expect(s).toBeLessThan(83);
  });

  it('one missed day lowers it only a little', () => {
    const h = daily();
    const all = linesFrom('d', '2027-01-04', 'd'.repeat(30));
    const missed = linesFrom('d', '2027-01-04', 'd'.repeat(29) + 'o');
    const a = habitStrengthAt(h, all, '2027-02-10', '2027-02-02');
    const b = habitStrengthAt(h, missed, '2027-02-10', '2027-02-02');
    expect(a - b).toBeLessThan(6);
    expect(a - b).toBeGreaterThan(0);
  });

  it('days that are not planned ("Not today", no line) leave it unchanged', () => {
    const h = daily({ rhythm_type: 'set_days', weekdays: [1, 2, 3, 4, 5] });
    const weekdaysOnly = linesFrom('d', '2027-01-04', 'ddddd..');
    const withSkip = linesFrom('d', '2027-01-04', 'ddddds.');
    const s1 = habitStrengthAt(h, weekdaysOnly, '2027-01-20', '2027-01-08');
    expect(habitStrengthAt(h, weekdaysOnly, '2027-01-20', '2027-01-10')).toBeCloseTo(s1);
    expect(habitStrengthAt(h, withSkip, '2027-01-20', '2027-01-10')).toBeCloseTo(s1);
  });

  it("today's open line does not count yet; a ticked one does", () => {
    const h = daily();
    const open = linesFrom('d', '2027-03-15', 'ddo');
    const done = linesFrom('d', '2027-03-15', 'ddd');
    const today = '2027-03-17';
    expect(habitStrengthAt(h, open, today, today)).toBeCloseTo(habitStrengthAt(h, open, today, '2027-03-16'));
    expect(habitStrengthAt(h, done, today, today)).toBeGreaterThan(habitStrengthAt(h, open, today, today));
  });

  it('a times-a-week habit counts the goal per week: misses only when the week is over', () => {
    const h = sport();
    // Week of 4 Jan: done Mon and Wed (2 of 3). Lines stay on the card until the goal is met.
    const lines = linesFrom('s', '2027-01-04', 'dodoooo');
    const f = strengthFactor(3);
    const afterTwo = smooth(smooth(0, true, f), true, f);
    expect(habitStrengthAt(h, lines, '2027-01-20', '2027-01-08')).toBeCloseTo(afterTwo);
    expect(habitStrengthAt(h, lines, '2027-01-20', '2027-01-10')).toBeCloseTo(smooth(afterTwo, false, f));
    // During the current week nothing is taken off yet.
    expect(habitStrengthAt(h, lines, '2027-01-08', '2027-01-08')).toBeCloseTo(afterTwo);
  });

  it("a resolution's strength is the average of its habits, weighted by habit lines a week", () => {
    const workout = daily({ id: 'w' });
    const sp = sport();
    const lines = [...linesFrom('w', '2027-01-04', 'ddddddd'), ...linesFrom('s', '2027-01-04', 'ddd....')];
    const today = '2027-01-11';
    const sw = habitStrengthAt(workout, lines, today, '2027-01-10');
    const ss = habitStrengthAt(sp, lines, today, '2027-01-10');
    expect(resolutionStrengthAt([workout, sp], lines, today, '2027-01-10')).toBeCloseTo((7 * sw + 3 * ss) / 10);
  });

  it('a paused habit is not counted in the average', () => {
    const workout = daily({ id: 'w' });
    const paused = sport({ active: false });
    const lines = [...linesFrom('w', '2027-01-04', 'ddddddd'), ...linesFrom('s', '2027-01-04', 'oooo...')];
    const today = '2027-01-11';
    expect(resolutionStrengthAt([workout, paused], lines, today, '2027-01-10')).toBeCloseTo(
      habitStrengthAt(workout, lines, today, '2027-01-10'),
    );
  });
});

describe('levels', () => {
  it('Starting 0–24, Building 25–49, Steady 50–79, Second nature 80–100', () => {
    expect(levelName(0)).toBe('Starting');
    expect(levelName(24)).toBe('Starting');
    expect(levelName(25)).toBe('Building');
    expect(levelName(49)).toBe('Building');
    expect(levelName(50)).toBe('Steady');
    expect(levelName(79)).toBe('Steady');
    expect(levelName(80)).toBe('Second nature');
    expect(levelName(100)).toBe('Second nature');
  });

  it('uses the shown (rounded) strength', () => {
    expect(levelIndex(24.4)).toBe(0);
    expect(levelIndex(24.6)).toBe(1);
    expect(levelIndex(79.5)).toBe(3);
  });
});

describe('"Second nature in about n weeks"', () => {
  it('days until 80 at the pace of the last 4 weeks, in weeks', () => {
    // 70 now, 56 four weeks ago: +0.5 a day → 20 days → about 3 weeks.
    expect(secondNatureWeeks(70, 56)).toBe(3);
    expect(secondNatureWeeks(79, 75)).toBe(1);
  });

  it('hidden when more than 3 months away', () => {
    expect(secondNatureWeeks(40, 38)).toBeNull();
  });

  it('hidden when strength is going down or flat', () => {
    expect(secondNatureWeeks(60, 65)).toBeNull();
    expect(secondNatureWeeks(60, 60)).toBeNull();
  });

  it('hidden once it is second nature', () => {
    expect(secondNatureWeeks(84, 70)).toBeNull();
  });
});

describe('strength trend colours', () => {
  it('not lower than a week ago: green, ↑ (→ when equal)', () => {
    expect(strengthTrend(60, 62, 65)).toEqual({ colour: 'green', arrow: '↑', downWeeks: 0 });
    expect(strengthTrend(60, 62, 62)).toEqual({ colour: 'green', arrow: '→', downWeeks: 0 });
  });

  it('lower than a week ago: orange ↘', () => {
    expect(strengthTrend(60, 62, 61)).toEqual({ colour: 'orange', arrow: '↘', downWeeks: 1 });
  });

  it('lower two weeks in a row: red ↘', () => {
    expect(strengthTrend(64, 62, 61)).toEqual({ colour: 'red', arrow: '↘', downWeeks: 2 });
  });

  it('back to green as soon as a week goes up', () => {
    expect(strengthTrend(62, 61, 61.6)).toEqual({ colour: 'green', arrow: '↑', downWeeks: 0 });
  });
});

describe('ISO weeks and months (Thursday rule)', () => {
  it('a week belongs to the month of its Thursday', () => {
    expect(weekMonth('2027-03-29')).toEqual({ year: 2027, month: 4 }); // Thu 1 April
    expect(weekMonth('2027-03-22')).toEqual({ year: 2027, month: 3 });
    expect(weekMonth('2026-12-28')).toEqual({ year: 2026, month: 12 }); // Thu 31 December
    expect(weekMonth('2027-12-27')).toEqual({ year: 2027, month: 12 }); // Thu 30 December
  });

  it("a month's weeks are the Mondays whose Thursday is in it (4 or 5)", () => {
    expect(mondaysOfMonth(2027, 3)).toEqual(['2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22']);
    expect(mondaysOfMonth(2027, 4)).toEqual(['2027-03-29', '2027-04-05', '2027-04-12', '2027-04-19', '2027-04-26']);
    expect(mondaysOfMonth(2027, 1)[0]).toBe('2027-01-04');
  });

  it("a year's weeks follow ISO numbering (52 or 53)", () => {
    const y27 = mondaysOfIsoYear(2027);
    expect(y27.length).toBe(52);
    expect(y27[0]).toBe('2027-01-04');
    expect(mondaysOfIsoYear(2026).length).toBe(53);
    expect(mondaysOfIsoYear(2026)[52]).toBe('2026-12-28');
  });

  it('quarters by the Thursday', () => {
    expect(quarterOf('2027-03-22')).toBe(0);
    expect(quarterOf('2027-03-29')).toBe(1);
    expect(quarterOf('2027-12-27')).toBe(3);
  });
});

describe('planned habit lines', () => {
  it('times a week: goal × days passed ÷ 7, rounded down (Sport 3× on Wednesday = 1)', () => {
    const h = sport();
    const lines = linesFrom('s', '2027-03-15', 'ooo');
    expect(habitWeek(h, lines, '2027-03-15', '2027-03-15').plannedSoFar).toBe(0);
    expect(habitWeek(h, lines, '2027-03-15', '2027-03-16').plannedSoFar).toBe(0);
    expect(habitWeek(h, lines, '2027-03-15', '2027-03-17').plannedSoFar).toBe(1);
    expect(habitWeek(h, linesFrom('s', '2027-03-15', 'ooooo'), '2027-03-15', '2027-03-19').plannedSoFar).toBe(2);
    expect(habitWeek(h, lines, '2027-03-15', '2027-03-17').plannedFull).toBe(3);
  });

  it('times a week: days after the goal was met still count as passed', () => {
    const h = sport();
    const lines = linesFrom('s', '2027-03-15', 'ddd....');
    const w = habitWeek(h, lines, '2027-03-15', '2027-03-21');
    expect(w).toMatchObject({ done: 3, plannedSoFar: 3, plannedFull: 3 });
  });

  it("daily: lines up to now; today's open line is not planned yet", () => {
    const h = daily();
    const lines = linesFrom('d', '2027-03-15', 'dodo');
    const w = habitWeek(h, lines, '2027-03-15', '2027-03-18');
    expect(w).toMatchObject({ done: 2, plannedSoFar: 3, plannedFull: 7 });
  });

  it('"Not today" lines are not planned', () => {
    const w = habitWeek(daily(), linesFrom('d', '2027-03-15', 'dsd'), '2027-03-15', '2027-03-18');
    expect(w.plannedSoFar).toBe(2);
    expect(w.plannedFull).toBe(6);
  });

  it('a habit that starts mid-week is only planned from its start', () => {
    const h = daily({ start: '2027-03-18' });
    const w = habitWeek(h, linesFrom('d', '2027-03-18', 'd'), '2027-03-15', '2027-03-18');
    expect(w).toMatchObject({ done: 1, plannedSoFar: 1, plannedFull: 4 });
  });
});

describe('on-schedule colours', () => {
  const habits = [daily({ id: 'a' }), daily({ id: 'b' })];

  it('a new week opens green (nothing planned yet)', () => {
    expect(weekTotals(habits, [], '2027-03-15', '2027-03-15').colour).toBe('green');
    expect(weekTotals(habits, linesFrom('a', '2027-03-15', 'o'), '2027-03-15', '2027-03-15').colour).toBe('green');
  });

  it('≥ 0.70 green, 0.50–0.69 orange, < 0.50 red, up to now only', () => {
    // 10 lines planned so far (Mon–Fri, two habits).
    const make = (a: string, b: string) => [...linesFrom('a', '2027-03-15', a), ...linesFrom('b', '2027-03-15', b)];
    const today = '2027-03-20'; // Saturday: Mon–Fri are passed, today's open lines do not count.
    expect(weekTotals(habits, make('ddddoo', 'ddoooo'), '2027-03-15', today)).toMatchObject({ done: 6, plannedSoFar: 10, colour: 'orange' });
    expect(weekTotals(habits, make('ddddoo', 'dddooo'), '2027-03-15', today).colour).toBe('green');
    expect(weekTotals(habits, make('ddddoo', 'dooooo'), '2027-03-15', today).colour).toBe('orange');
    expect(weekTotals(habits, make('ddddoo', 'oooooo'), '2027-03-15', today).colour).toBe('red');
  });

  it('skipping habits turns the ring orange, then red', () => {
    const today = '2027-03-18';
    const day1 = [...linesFrom('a', '2027-03-15', 'dddo'), ...linesFrom('b', '2027-03-15', 'dooo')];
    expect(weekTotals(habits, day1, '2027-03-15', today).colour).toBe('orange'); // 4 of 6
    const day2 = [...linesFrom('a', '2027-03-15', 'dooo'), ...linesFrom('b', '2027-03-15', 'dooo')];
    expect(weekTotals(habits, day2, '2027-03-15', today).colour).toBe('red'); // 2 of 6
  });

  it('the full week planned is the "of" number (12 of 29 style)', () => {
    const lines = [...linesFrom('a', '2027-03-15', 'ddo'), ...linesFrom('s', '2027-03-15', 'ooo')];
    const t = weekTotals([daily({ id: 'a' }), sport({ id: 's' })], lines, '2027-03-15', '2027-03-17');
    expect(t.plannedFull).toBe(10);
    expect(t.done).toBe(2);
  });

  it('extra ticks above a goal do not count', () => {
    const t = weekTotals([sport()], linesFrom('s', '2027-03-15', 'dddd'), '2027-03-15', '2027-03-21');
    expect(t.done).toBe(3);
  });
});

describe('week squares', () => {
  const move = [daily({ id: 'w' }), sport({ id: 's' })];
  const week = '2027-03-08';
  const today = '2027-03-17';

  it('green: every habit met its weekly goal', () => {
    const lines = [...linesFrom('w', week, 'ddddddd'), ...linesFrom('s', week, 'ddd....')];
    expect(weekSquare(move, lines, week, today)).toBe('green');
  });

  it('light green: at least once, goal not met', () => {
    const lines = [...linesFrom('w', week, 'ddddddd'), ...linesFrom('s', week, 'ddooooo')];
    expect(weekSquare(move, lines, week, today)).toBe('partly');
  });

  it('empty: not done that week', () => {
    const lines = [...linesFrom('w', week, 'ooooooo'), ...linesFrom('s', week, 'ooooooo')];
    expect(weekSquare(move, lines, week, today)).toBe('empty');
  });

  it('dashed: a week still to come (and the current week until something is done)', () => {
    expect(weekSquare(move, [], '2027-03-22', today)).toBe('future');
    expect(weekSquare(move, linesFrom('w', '2027-03-15', 'ooo'), '2027-03-15', today)).toBe('future');
    expect(weekSquare(move, linesFrom('w', '2027-03-15', 'doo'), '2027-03-15', today)).toBe('partly');
  });

  it('left out before the habit existed', () => {
    const late = [daily({ id: 'w', start: '2027-03-01' })];
    expect(weekSquare(late, [], '2027-02-22', today)).toBe('none');
  });
});

describe('runs', () => {
  const G: WeekSquare = 'green';
  const P: WeekSquare = 'partly';
  const E: WeekSquare = 'empty';
  const F: WeekSquare = 'future';

  it('weeks in a row with the goal met; a partly week ends a run', () => {
    expect(runs([G, G, P, G, G, G, F])).toMatchObject({ current: 3, best: 3 });
    expect(runs([G, G, G, G, G, P, G, F])).toMatchObject({ current: 1, best: 5 });
    expect(runs([G, G, E, F])).toMatchObject({ current: 0, best: 2 });
  });

  it('the current week counts once its goal is met (and does not break the run before that)', () => {
    expect(runs([G, G, G, F]).current).toBe(3);
    expect(runs([G, G, G, P]).current).toBe(3);
    expect(runs([G, G, G, G]).current).toBe(4);
  });

  it('weeks left out do not break a run', () => {
    expect(runs([G, 'none', G, F]).current).toBe(2);
  });

  it('best run never goes down', () => {
    expect(runs([G, P, F], 6).best).toBe(6);
    expect(runs([G, G, G, G, G, G, G, F], 6).best).toBe(7);
  });

  it('knows the best run before the current one (for the milestone)', () => {
    expect(runs([G, G, P, G, G, G, F]).bestBefore).toBe(2);
  });
});

describe('planned tasks (all lines on the card)', () => {
  const t = (over: Partial<PTask>): PTask => ({
    list: 'day', date: '2027-03-15', came_from_date: null, done: false, deleted: false, skipped: false, ...over,
  });
  const today = '2027-03-17';

  it('a line counts for the day it was on the card at midnight, done or not', () => {
    const rows = [
      t({ done: true }),
      // Not done: moved to Next at midnight, still planned on Monday.
      t({ list: 'next', date: null, came_from_date: '2027-03-15' }),
      t({ date: '2027-03-16', done: true }),
    ];
    expect(countTasks(rows, '2027-03-15', '2027-03-21', today)).toMatchObject({ done: 2, plannedSoFar: 3 });
  });

  it('deleted lines and "Not today" lines are not counted', () => {
    const rows = [t({ deleted: true }), t({ skipped: true }), t({ done: true })];
    expect(countTasks(rows, '2027-03-15', '2027-03-21', today)).toMatchObject({ done: 1, plannedSoFar: 1 });
  });

  it('a moved task counts on the day it ends up', () => {
    const rows = [t({ date: '2027-03-16', done: true })];
    expect(countTasks(rows, '2027-03-16', '2027-03-16', today).plannedSoFar).toBe(1);
    expect(countTasks(rows, '2027-03-15', '2027-03-15', today).plannedSoFar).toBe(0);
  });

  it("today's open lines and later days count in the total, not in planned so far", () => {
    const rows = [t({ date: today }), t({ date: today, done: true }), t({ date: '2027-03-19' })];
    expect(countTasks(rows, '2027-03-15', '2027-03-21', today)).toEqual({ done: 1, plannedSoFar: 1, total: 3 });
  });

  it('habit lines still to come are added to the total', () => {
    const h = daily();
    // Wednesday: Thu–Sun still to come.
    expect(predictedHabitLines([h], [], '2027-03-15', '2027-03-21', today)).toBe(4);
    const s = sport();
    // Sport: 1 done, today's line open → 1 more to come this week.
    expect(predictedHabitLines([s], linesFrom('s', '2027-03-15', 'dod'.replace(/d$/, 'o')), '2027-03-15', '2027-03-21', today)).toBe(1);
  });
});

describe('tree rings', () => {
  it('month: all weeks equally wide', () => {
    const b = monthBands(5, 74);
    expect(b.map((x) => +(x.outer - x.inner).toFixed(2))).toEqual([14.8, 14.8, 14.8, 14.8, 14.8]);
    expect(b[0].inner).toBe(0);
    expect(b[4].outer).toBeCloseTo(74);
  });

  it('centre is a filled disc, then bands with a 1.5 px gap', () => {
    const b = monthBands(5, 74);
    const disc = drawBand(b[0], 0);
    expect(disc.kind).toBe('disc');
    expect(disc.r).toBeCloseTo(14.05);
    const ring = drawBand(b[1], 1);
    expect(ring.kind).toBe('ring');
    expect(ring.r).toBeCloseTo(22.2);
    expect(ring.kind === 'ring' && ring.width).toBeCloseTo(13.3);
  });

  it('the gap is at most 25% of a thin band', () => {
    expect(bandGap({ inner: 10, outer: 12 })).toBeCloseTo(0.5);
    expect(bandGap({ inner: 10, outer: 30 })).toBe(1.5);
  });

  it('year: widths grow towards the outside, weight 0.3 + 1.3 × (i ÷ (n−1))²', () => {
    const b = yearBands(11, 33);
    const w = b.map((x) => x.outer - x.inner);
    const weights = Array.from({ length: 11 }, (_, i) => 0.3 + 1.3 * (i / 10) ** 2);
    const sum = weights.reduce((a, x) => a + x, 0);
    w.forEach((x, i) => expect(x).toBeCloseTo((33 * weights[i]) / sum));
    expect(b[10].outer).toBeCloseTo(33);
    for (let i = 1; i < w.length; i++) expect(w[i]).toBeGreaterThan(w[i - 1]);
  });

  it('year: one week is a single disc of the full radius', () => {
    expect(yearBands(1, 20)).toEqual([{ inner: 0, outer: 20 }]);
  });

  it('year circle: 30% of full size in week 1, full size in week 52', () => {
    expect(yearRadius(1, 74)).toBeCloseTo(0.3 * 74);
    expect(yearRadius(52, 74)).toBeCloseTo(74);
    expect(yearRadius(53, 74)).toBeCloseTo(74);
    expect(yearRadius(27, 74)).toBeGreaterThan(0.3 * 74);
  });
});

describe('moments', () => {
  it('the bar text', () => {
    expect(momentText('Move', 87, 70.2, 71.4)).toEqual({ title: 'Move · 87 times this year', sub: 'Strength 70 → 71' });
    expect(momentText('Reading', 1, 4.6, 9.4).title).toBe('Reading · 1 time this year');
  });

  it('not shown again when the same habit line is unticked and ticked within a minute', () => {
    expect(shouldShowMoment(undefined, 1000)).toBe(true);
    expect(shouldShowMoment(1000, 1000 + 30_000)).toBe(false);
    expect(shouldShowMoment(1000, 1000 + 61_000)).toBe(true);
  });
});

describe('milestones', () => {
  it('a new level (Building, Steady, Second nature), never for going down', () => {
    expect(newMilestones({ level: 2, currentRun: 0, bestBefore: 0, anyGreenWeek: false }, [{ kind: 'level', value: 1 }])).toEqual([
      { kind: 'level', value: 2 },
    ]);
    expect(newMilestones({ level: 1, currentRun: 0, bestBefore: 0, anyGreenWeek: false }, [{ kind: 'level', value: 2 }])).toEqual([]);
    expect(newMilestones({ level: 0, currentRun: 0, bestBefore: 0, anyGreenWeek: false }, [])).toEqual([]);
  });

  it('a new best run (2 weeks or more), once per length', () => {
    const a = { level: 0, currentRun: 3, bestBefore: 2, anyGreenWeek: true };
    const stored = [{ kind: 'first_full_week' as const, value: 1 }];
    expect(newMilestones(a, stored)).toEqual([{ kind: 'best_run', value: 3 }]);
    expect(newMilestones(a, [...stored, { kind: 'best_run', value: 3 }])).toEqual([]);
    expect(newMilestones({ ...a, currentRun: 3, bestBefore: 4 }, stored)).toEqual([]);
  });

  it('the first fully green week, once', () => {
    const a = { level: 0, currentRun: 1, bestBefore: 0, anyGreenWeek: true };
    expect(newMilestones(a, [])).toEqual([{ kind: 'first_full_week', value: 1 }]);
    expect(newMilestones(a, [{ kind: 'first_full_week', value: 1 }])).toEqual([]);
  });

  it('card text', () => {
    expect(milestoneText('level', 3, 'Eat healthy').title).toBe('Second nature. Eat healthy is part of who you are now.');
    expect(milestoneText('best_run', 5, 'Move').title).toBe('Best run: 5 weeks in a row.');
    expect(milestoneText('first_full_week', 1, 'Sleep').title).toBe('A full week. Every goal of Sleep met.');
  });
});
