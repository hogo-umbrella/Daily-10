import { pickHabitNudge, weekReviewedMood, weekReviewedText } from '../okidoReview';

describe('Week reviewed (A7)', () => {
  it('follows the ring colour', () => {
    expect(weekReviewedMood('green')).toBe('happy');
    expect(weekReviewedMood('orange')).toBe('calm');
    expect(weekReviewedMood('red')).toBe('sad');
  });
  it('has a subtext only for a good week', () => {
    expect(weekReviewedText('happy')).toEqual({ title: 'Week reviewed', subtext: 'A good week.' });
    expect(weekReviewedText('calm').subtext).toBeNull();
    expect(weekReviewedText('sad').subtext).toBeNull();
  });
});

describe('pickHabitNudge (item 16)', () => {
  const row = (habitId: string, done: number, planned: number) => ({ habitId, done, planned });

  it('matches the reference', () => {
    const n = pickHabitNudge([row('w', 6, 7), row('s', 2, 3), row('e', 5, 5), row('r', 2, 7), row('b', 4, 7)]);
    expect(n).toEqual({ habitId: 'r', done: 2, planned: 7, lower: 3, text: 'Two of seven. Try three days?' });
  });
  it('picks the lowest share only', () => {
    expect(pickHabitNudge([row('a', 2, 7), row('b', 1, 5)])?.habitId).toBe('b');
  });
  it('takes the first on a tie', () => {
    expect(pickHabitNudge([row('a', 1, 4), row('b', 1, 4)])?.habitId).toBe('a');
  });
  it('needs fewer than half', () => {
    expect(pickHabitNudge([row('a', 2, 4)])).toBeNull();
    expect(pickHabitNudge([row('a', 3, 7)])?.text).toBe('Three of seven. Try four days?');
  });
  it('is not shown when the lowest habit is at half or more, even if others qualify later', () => {
    expect(pickHabitNudge([row('a', 4, 7), row('b', 7, 7)])).toBeNull();
  });
  it('never suggests planned or more', () => {
    expect(pickHabitNudge([row('a', 0, 1)])).toBeNull();
    expect(pickHabitNudge([row('a', 0, 2)])).toMatchObject({ lower: 1, text: 'Zero of two. Try one day?' });
  });
  it('skips rows with nothing planned', () => {
    expect(pickHabitNudge([row('a', 0, 0)])).toBeNull();
    expect(pickHabitNudge([])).toBeNull();
  });
});
