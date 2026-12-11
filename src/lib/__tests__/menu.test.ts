import { MENU_SECTIONS, findMenuSection } from '../menu';

describe('Menu', () => {
  it('has the rows from the spec, in order (Good to know under Birthdays, feedback 1 item 6)', () => {
    expect(MENU_SECTIONS.map((s) => s.title)).toEqual([
      'Resolutions and habits',
      'Repeating tasks',
      'Birthdays',
      'Good to know',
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
