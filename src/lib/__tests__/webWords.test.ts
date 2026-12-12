import { clickWords } from '../webWords';

describe('clickWords', () => {
  it('says click on the website only', () => {
    expect(clickWords('Tap the first day.', true)).toBe('Click the first day.');
    expect(clickWords('To make one, tap a task on Today.', true)).toBe('To make one, click a task on Today.');
    expect(clickWords('Tap the first day.', false)).toBe('Tap the first day.');
    expect(clickWords('Taping a box', true)).toBe('Taping a box');
  });
});
