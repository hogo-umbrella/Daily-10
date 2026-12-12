import { webLayoutFor } from '@/components/useWebLayout';

describe('webLayoutFor', () => {
  it('is always the phone layout in the iPhone app', () => {
    expect(webLayoutFor('ios', 1400)).toBe('phone');
  });
  it('picks phone, tablet or laptop on the website by width', () => {
    expect(webLayoutFor('web', 390)).toBe('phone');
    expect(webLayoutFor('web', 759)).toBe('phone');
    expect(webLayoutFor('web', 760)).toBe('tablet');
    expect(webLayoutFor('web', 1119)).toBe('tablet');
    expect(webLayoutFor('web', 1120)).toBe('laptop');
  });
});
