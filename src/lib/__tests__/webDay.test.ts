import { dayFromSearch, dayPath } from '../webDay';

describe('web day address', () => {
  it('reads a real day only', () => {
    expect(dayFromSearch('?day=2026-12-14')).toBe('2026-12-14');
    expect(dayFromSearch('?day=2026-02-30')).toBeNull();
    expect(dayFromSearch('?day=tomorrow')).toBeNull();
    expect(dayFromSearch('')).toBeNull();
  });
  it('keeps today plain', () => {
    expect(dayPath('2026-12-12', '2026-12-12')).toBe('/today');
    expect(dayPath('2026-12-14', '2026-12-12')).toBe('/today?day=2026-12-14');
  });
});
