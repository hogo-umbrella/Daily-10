import {
  bundleLabel,
  rowNote,
  canActivate,
  canPlanStep,
  deleteProjectText,
  firstOpenStep,
  fromLabel,
  laterPlaceText,
  MAX_ACTIVE_PROJECTS,
  newProjectStatus,
  pickDayOptions,
  waitLabel,
} from '../later';
import { isInWeekBundle, splitNext } from '../rules';

const steps = [
  { id: 'a', done: true, position: 0 },
  { id: 'b', done: true, position: 1 },
  { id: 'c', done: false, position: 2 },
  { id: 'd', done: false, position: 3 },
];

describe('project steps: only the next open step can go to a day', () => {
  it('the next open step is the first step that is not done, in card order', () => {
    expect(firstOpenStep(steps)?.id).toBe('c');
    // Order comes from position, not from the array.
    expect(firstOpenStep([...steps].reverse())?.id).toBe('c');
  });

  it('only that step may be planned', () => {
    expect(canPlanStep(steps, 'c')).toBe(true);
    expect(canPlanStep(steps, 'd')).toBe(false);
    expect(canPlanStep(steps, 'a')).toBe(false);
  });

  it('after reordering, the new first open step is the one that may be planned', () => {
    const reordered = steps.map((s) => (s.id === 'd' ? { ...s, position: 2 } : s.id === 'c' ? { ...s, position: 3 } : s));
    expect(canPlanStep(reordered, 'd')).toBe(true);
    expect(canPlanStep(reordered, 'c')).toBe(false);
  });

  it('no open step: nothing can be planned', () => {
    const allDone = steps.map((s) => ({ ...s, done: true }));
    expect(firstOpenStep(allDone)).toBeNull();
    expect(canPlanStep(allDone, 'c')).toBe(false);
  });
});

describe('project cards: ten lines, max three active', () => {
  it('three active is the limit', () => {
    expect(MAX_ACTIVE_PROJECTS).toBe(3);
    expect(newProjectStatus(0)).toBe('active');
    expect(newProjectStatus(2)).toBe('active');
    expect(newProjectStatus(3)).toBe('parked');
    expect(canActivate(2)).toBe(true);
    expect(canActivate(3)).toBe(false);
  });

  it('the delete question names the project and its number of steps', () => {
    expect(deleteProjectText('Website: new photos', 5)).toBe('“Website: new photos” and its 5 steps will be removed.');
    expect(deleteProjectText('Garden', 1)).toBe('“Garden” and its 1 step will be removed.');
    expect(deleteProjectText('Garden', 0)).toBe('“Garden” will be removed.');
  });
});

describe('Next: labels and the one-week bundle', () => {
  const today = '2027-03-17';

  it('midnight arrivals are labelled, hand-added tasks are not', () => {
    expect(fromLabel('2027-03-15')).toBe('from Mon 15');
    expect(fromLabel(null)).toBeNull();
  });

  it('a task is bundled only when it came from more than seven days ago', () => {
    expect(isInWeekBundle('2027-03-10', today)).toBe(false); // exactly 7 days
    expect(isInWeekBundle('2027-03-09', today)).toBe(true); // 8 days
    expect(isInWeekBundle(null, today)).toBe(false); // hand-added never bundles
  });

  it('splits Next into the main list and the bundle, keeping order', () => {
    const tasks = [
      { id: '1', came_from_date: '2027-03-15' },
      { id: '2', came_from_date: '2027-02-01' },
      { id: '3', came_from_date: null },
      { id: '4', came_from_date: '2027-03-01' },
    ];
    const { main, bundle } = splitNext(tasks, today);
    expect(main.map((t) => t.id)).toEqual(['1', '3']);
    expect(bundle.map((t) => t.id)).toEqual(['2', '4']);
  });

  it('bundle row and wait times', () => {
    expect(bundleLabel(3)).toBe('3 tasks waiting over a week');
    expect(bundleLabel(1)).toBe('1 task waiting over a week');
    expect(waitLabel('2027-03-09', today)).toBe('1 week');
    expect(waitLabel('2027-03-03', today)).toBe('2 weeks');
    expect(waitLabel('2027-02-10', today)).toBe('5 weeks');
    expect(waitLabel('2026-12-01', today)).toBe('3 months');
  });

  it('where a task sits, for the sheet', () => {
    expect(laterPlaceText('next', '2027-03-16')).toBe('On Next, from Tue 16');
    expect(laterPlaceText('next', null)).toBe('On Next');
    expect(laterPlaceText('someday', '2027-03-16')).toBe('On Someday');
  });

  it('pick a day offers today and the next two weeks', () => {
    const opts = pickDayOptions(today);
    expect(opts).toHaveLength(14);
    expect(opts[0]).toEqual({ key: today, label: 'Today' });
    expect(opts[1].label).toBe('Tomorrow');
    expect(opts[2]).toEqual({ key: '2027-03-19', label: 'Fri 19' });
  });
});

describe('row note with a repeating task', () => {
  it('joins the label and the rhythm', () => {
    expect(rowNote('from Mon 15', 'every month, 1st')).toBe('from Mon 15 · every month, 1st');
    expect(rowNote(null, 'every Thursday')).toBe('every Thursday');
    expect(rowNote('from Mon 15', null)).toBe('from Mon 15');
    expect(rowNote(null, undefined)).toBeNull();
  });
});

describe('byWhenLabel', () => {
  const { byWhenLabel } = jest.requireActual('../later') as typeof import('../later');
  it('shows a picked date as a day, and older text as typed', () => {
    expect(byWhenLabel(null, () => 'x')).toBeNull();
    expect(byWhenLabel('2027-07-31', () => 'Sat 31 Jul')).toBe('by Sat 31 Jul');
    expect(byWhenLabel('July', () => 'x')).toBe('by July');
  });
});
