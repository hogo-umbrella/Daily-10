import {
  countdownText, hasEnded, hideNote, inDaysText, isVisibleOn, nextYear, rangeText, rollForward,
  sortForDay, splitForList, summaryText, tapRange, type GoodToKnow,
} from '../goodToKnow';

const note = (over: Partial<GoodToKnow> = {}): GoodToKnow => ({
  id: 'n', text: 'Chinese New Year: factories closing soon', fromDate: '2027-01-09', untilDate: '2027-02-06',
  repeatsYearly: false, hiddenOn: null, createdAt: '2026-12-01T00:00:00Z', ...over,
});

describe('good to know (feedback 1, item 6)', () => {
  it('shows from From until Until, both included', () => {
    expect(isVisibleOn(note(), '2027-01-08')).toBe(false);
    expect(isVisibleOn(note(), '2027-01-09')).toBe(true);
    expect(isVisibleOn(note(), '2027-02-06')).toBe(true);
    expect(isVisibleOn(note(), '2027-02-07')).toBe(false);
  });

  it('× hides it for that day only', () => {
    const n = note({ hiddenOn: '2027-01-18' });
    expect(isVisibleOn(n, '2027-01-18')).toBe(false);
    expect(isVisibleOn(n, '2027-01-19')).toBe(true);
  });

  it('every year: after the last day both dates move on a year', () => {
    expect(rollForward(note({ repeatsYearly: true }), '2027-02-07')).toEqual({ fromDate: '2028-01-09', untilDate: '2028-02-06' });
    expect(rollForward(note({ repeatsYearly: true }), '2027-02-06')).toBeNull();
    expect(rollForward(note(), '2027-03-01')).toBeNull();
    // Not opened for years: catches up.
    expect(rollForward(note({ repeatsYearly: true }), '2030-01-01')).toEqual({ fromDate: '2030-01-09', untilDate: '2030-02-06' });
  });

  it('a range over New Year rolls over as a whole', () => {
    const n = note({ fromDate: '2026-12-21', untilDate: '2027-01-03', repeatsYearly: true });
    expect(rollForward(n, '2027-01-04')).toEqual({ fromDate: '2027-12-21', untilDate: '2028-01-03' });
  });

  it('29 February becomes 28 February in a year without it', () => {
    expect(nextYear('2028-02-29')).toBe('2029-02-28');
    expect(nextYear('2027-02-28')).toBe('2028-02-28');
    expect(nextYear('2027-03-01')).toBe('2028-03-01');
  });

  it('countdown to the last day', () => {
    expect(countdownText('2027-02-06', '2027-01-18')).toBe('19 days');
    expect(countdownText('2027-01-19', '2027-01-18')).toBe('tomorrow');
    expect(countdownText('2027-01-18', '2027-01-18')).toBe('today');
    expect(inDaysText('2027-02-06', '2027-01-18')).toBe('In 19 days · Sat 6 Feb');
  });

  it('texts', () => {
    expect(hideNote('2027-02-06', '2027-01-18')).toBe('It shows again tomorrow, until Sat 6 Feb.');
    expect(hideNote('2027-02-06', '2027-02-06')).toBe('It’s gone after today.');
    expect(rangeText('2026-12-21', '2027-01-03', true)).toBe('Mon 21 Dec – Sun 3 Jan · every year');
    expect(rangeText('2027-01-09', '2027-02-06')).toBe('Sat 9 Jan – Sat 6 Feb');
    expect(summaryText('2027-01-09', '2027-02-06', true)).toBe('On your Today screen for 29 days, every year.');
    expect(summaryText('2027-01-09', '2027-02-06', false)).toBe('On your Today screen for 29 days.');
    expect(summaryText('2027-01-09', '2027-01-09', false)).toBe('On your Today screen for 1 day.');
  });

  it('one-time notes end; yearly ones do not', () => {
    expect(hasEnded(note(), '2027-02-07')).toBe(true);
    expect(hasEnded(note({ repeatsYearly: true }), '2027-02-07')).toBe(false);
    const { current, ended } = splitForList([note({ id: 'a' }), note({ id: 'b', untilDate: '2027-03-01' })], '2027-02-10');
    expect(current.map((n) => n.id)).toEqual(['b']);
    expect(ended.map((n) => n.id)).toEqual(['a']);
  });

  it('on Today: soonest last day first', () => {
    const out = sortForDay([note({ id: 'late', untilDate: '2027-03-01' }), note({ id: 'soon' })]);
    expect(out.map((n) => n.id)).toEqual(['soon', 'late']);
  });

  it('range picker: first tap From, second Until, swapped if earlier, third starts again', () => {
    let r = tapRange({ from: null, until: null }, '2027-01-09');
    expect(r).toEqual({ from: '2027-01-09', until: null });
    r = tapRange(r, '2027-02-06');
    expect(r).toEqual({ from: '2027-01-09', until: '2027-02-06' });
    r = tapRange(r, '2027-01-20');
    expect(r).toEqual({ from: '2027-01-20', until: null });
    expect(tapRange(r, '2027-01-10')).toEqual({ from: '2027-01-10', until: '2027-01-20' });
    expect(tapRange(r, '2027-01-20')).toEqual({ from: '2027-01-20', until: '2027-01-20' });
  });
});
