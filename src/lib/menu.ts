// The Menu rows (docs/01-product-spec.md → Menu, App-Menu.png).
import { firstOccurrenceOnOrAfter, type RepeatPattern } from './repeat';

export type MenuSection = {
  slug: string;
  title: string;
  /** Short explanation under the title on the section screen (from App-Menu.png). */
  description?: string;
};

export const MENU_SECTIONS: MenuSection[] = [
  {
    slug: 'resolutions',
    title: 'Resolutions and habits',
    description: 'A resolution is what you want. Its habits are what you do for it.',
  },
  {
    slug: 'repeating',
    title: 'Repeating tasks',
    description:
      'Ordinary tasks that come back by themselves. To make one, tap a task on Today and choose Repeat…, or add one below.',
  },
  {
    slug: 'birthdays',
    title: 'Birthdays',
    description: 'On the day, a birthday shows in a box above your card. It never takes a line.',
  },
  {
    slug: 'good-to-know',
    title: 'Good to know',
    description: 'On the days you pick, it shows in a box above your card. It never takes a line. Tap × to hide it for the day.',
  },
  {
    slug: 'reminders',
    title: 'Reminders',
    description: 'One message per moment. If it is already done, nothing is sent.',
  },
  {
    slug: 'weekly-review',
    title: 'Weekly review',
    description: 'Once a week: your habits, and the tasks you did not do.',
  },
  { slug: 'account', title: 'Account and data' },
];

export function findMenuSection(slug: string): MenuSection | undefined {
  return MENU_SECTIONS.find((s) => s.slug === slug);
}

/**
 * A repeating task still running from `today` on (for Menu → Repeating tasks). A rule stopped
 * today (it ends today, so today's copy stays) has left the list.
 */
export function ruleIsActive(r: RepeatPattern & { ended_on?: string | null }, today: string): boolean {
  if (r.ended_on && r.ended_on <= today) return false;
  return firstOccurrenceOnOrAfter(r, today) !== null;
}
