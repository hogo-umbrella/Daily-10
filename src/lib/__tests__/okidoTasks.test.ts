import { isMoveToTomorrow, ordinalWord, tomorrowNudge } from '../okidoTasks';

describe('ordinalWord', () => {
  it('spells fourth to twelfth', () => {
    expect(ordinalWord(4)).toBe('fourth');
    expect(ordinalWord(5)).toBe('fifth');
    expect(ordinalWord(8)).toBe('eighth');
    expect(ordinalWord(9)).toBe('ninth');
    expect(ordinalWord(12, true)).toBe('Twelfth');
  });
  it('uses digits from 13', () => {
    expect(ordinalWord(13)).toBe('13th');
    expect(ordinalWord(21)).toBe('21st');
    expect(ordinalWord(22)).toBe('22nd');
    expect(ordinalWord(23)).toBe('23rd');
    expect(ordinalWord(111)).toBe('111th');
    expect(ordinalWord(112)).toBe('112th');
  });
});

describe('tomorrowNudge (item 15)', () => {
  it('moves without asking the first three times', () => {
    expect(tomorrowNudge(undefined)).toBeNull();
    expect(tomorrowNudge(0)).toBeNull();
    expect(tomorrowNudge(2)).toBeNull();
  });
  it('asks from the fourth time on, with the right ordinal', () => {
    expect(tomorrowNudge(3)).toBe('Fourth time to tomorrow.');
    expect(tomorrowNudge(4)).toBe('Fifth time to tomorrow.');
    expect(tomorrowNudge(11)).toBe('Twelfth time to tomorrow.');
    expect(tomorrowNudge(12)).toBe('13th time to tomorrow.');
  });
});

describe('isMoveToTomorrow', () => {
  const onDay = { list: 'day', date: '2026-12-12' };
  it('counts the Tomorrow button', () => {
    expect(isMoveToTomorrow('tomorrow', onDay, '2026-12-13', '2026-12-12')).toBe(true);
  });
  it('counts a picked date that is the next day', () => {
    expect(isMoveToTomorrow('date', onDay, '2026-12-13', '2026-12-12')).toBe(true);
    expect(isMoveToTomorrow('date', { list: 'day', date: '2026-12-15' }, '2026-12-16', '2026-12-12')).toBe(true);
    expect(isMoveToTomorrow('date', { list: 'next', date: null }, '2026-12-13', '2026-12-12')).toBe(true);
  });
  it('does not count other moves', () => {
    expect(isMoveToTomorrow('date', onDay, '2026-12-14', '2026-12-12')).toBe(false);
    expect(isMoveToTomorrow('next', onDay, null, '2026-12-12')).toBe(false);
  });
});
