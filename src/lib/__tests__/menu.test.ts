import { MENU_SECTIONS, findMenuSection } from '../menu';

describe('Menu', () => {
  it('has the six rows from the spec, in order', () => {
    expect(MENU_SECTIONS.map((s) => s.title)).toEqual([
      'Resolutions and habits',
      'Repeating tasks',
      'Birthdays',
      'Reminders',
      'Weekly review',
      'Account and data',
    ]);
  });
  it('finds a section by slug', () => {
    expect(findMenuSection('birthdays')?.title).toBe('Birthdays');
    expect(findMenuSection('nope')).toBeUndefined();
  });
});
