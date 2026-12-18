import {
  updatedLine, deviceTimeZone, formatDayTitle, toDateKey } from '../dates';

describe('formatDayTitle', () => {
  it('formats the Today title like the designs', () => {
    expect(formatDayTitle(new Date(2027, 2, 16))).toBe('Tue 16 March');
    expect(formatDayTitle(new Date(2027, 2, 17))).toBe('Wed 17 March');
  });
});

describe('toDateKey', () => {
  it('pads month and day', () => {
    expect(toDateKey(new Date(2027, 0, 4))).toBe('2027-01-04');
  });
  it('handles 29 February in a leap year', () => {
    expect(toDateKey(new Date(2028, 1, 29))).toBe('2028-02-29');
  });
});

describe('deviceTimeZone', () => {
  it('gives the IANA zone of this device', () => {
    const tz = deviceTimeZone();
    expect(typeof tz).toBe('string');
    expect(() => new Intl.DateTimeFormat('en-US', { timeZone: tz! })).not.toThrow();
  });
});

it('the version line at the bottom of the Menu', () => {
  expect(updatedLine(new Date(2026, 11, 18, 21, 5))).toBe('Updated 18 Dec, 21:05');
});
