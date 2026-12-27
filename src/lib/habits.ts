// Habit scheduling: which habits belong on a day's card.
// Spec (docs/01-product-spec.md, "Habit scheduling rules"):
// - Every day: on every card. Set days: on those weekdays.
// - Times a week: on the card each day until the week's count is reached.
//   "Not today" takes it off today; it returns tomorrow.
// - Habits never move to Next.
import { isoWeekday } from './dates';
import type { Habit } from './types';

export type HabitScheduleInput = Pick<
  Habit,
  'rhythm_type' | 'times_per_week' | 'weekdays' | 'status' | 'valid_from'
>;

/**
 * Is this habit due on this day?
 * @param doneElsewhereThisWeek for times-a-week habits: how many lines of this habit are
 *   done on the other days of the same Monday–Sunday week.
 */
export function isHabitDue(
  habit: HabitScheduleInput,
  dateKey: string,
  doneElsewhereThisWeek = 0,
): boolean {
  if (habit.status !== 'active') return false;
  if (dateKey < habit.valid_from) return false;
  switch (habit.rhythm_type) {
    case 'daily':
      return true;
    case 'set_days':
      return habit.weekdays.includes(isoWeekday(dateKey));
    case 'times_per_week': {
      const goal = Math.max(1, habit.times_per_week ?? 1);
      return doneElsewhereThisWeek < goal;
    }
  }
}

/** Habits in their set order (position), only those due on the day. */
export function habitsForDay<H extends HabitScheduleInput & { id: string; position: number }>(
  habits: H[],
  dateKey: string,
  doneElsewhereThisWeek: (habitId: string) => number = () => 0,
): H[] {
  return habits
    .filter((h) => isHabitDue(h, dateKey, doneElsewhereThisWeek(h.id)))
    .sort((a, b) => a.position - b.position);
}

/** "Padel" + "18:00" → "Padel 18:00" (the text on the line). */
export function choiceLineText(text: string, time?: string | null): string {
  const t = text.trim();
  const tm = (time ?? '').trim();
  return tm ? `${t} ${tm}` : t;
}

/** How a choice reads in the Choose sheet: "Padel, 18:00". */
export function choiceOptionLabel(text: string, time?: string | null): string {
  const tm = (time ?? '').trim();
  return tm ? `${text}, ${tm}` : text;
}

/**
 * The chips under the time field: the habit's own times first. A habit without any (learning,
 * reading) is more often about how long than about when, so it gets minutes.
 */
export function usualTimes(choices: { time?: string | null }[]): string[] {
  const fromChoices = choices.map((c) => (c.time ?? '').trim()).filter(Boolean);
  const all = fromChoices.length ? [...fromChoices, '18:00', '19:30', '20:00'] : ['30 min', '45 min', '60 min'];
  return [...new Set(all)].slice(0, 3);
}

/**
 * The time of an option the owner types: how long it takes or when it starts. Nothing changes
 * while typing; this tidies it afterwards. "60" → "60 min", "1830" → "18:30", "18:30" and
 * anything else ("1 hour") stay as typed.
 */
export function tidyChoiceTime(raw: string): string {
  const t = raw.trim();
  const clock = /^([01]?\d|2[0-3])[:.]?([0-5]\d)$/.exec(t);
  if (clock && (t.length === 4 || /[:.]/.test(t))) return `${clock[1]}:${clock[2]}`;
  if (/^\d{1,3}:?$/.test(t)) return parseInt(t, 10) > 0 ? `${parseInt(t, 10)} min` : '';
  return t;
}

/**
 * Format digits typed on a number pad as a time: "18" → "18:", "1830" → "18:30".
 * Keeps at most four digits.
 */
export function formatTimeInput(raw: string, previous = ''): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  // Deleting the colon: drop the digit before it too.
  if (previous.endsWith(':') && raw.length < previous.length) return digits.slice(0, 1);
  if (digits.length <= 1) return digits;
  if (digits.length === 2) return `${digits}:`;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The habit's rhythm in words, for "Rhythm… · <current rhythm>" on the habit sheet. */
export function habitRhythmText(h: Pick<Habit, 'rhythm_type' | 'times_per_week' | 'weekdays'>): string {
  if (h.rhythm_type === 'times_per_week') {
    const n = h.times_per_week ?? 1;
    return n === 1 ? 'Once a week' : `${n} times a week`;
  }
  if (h.rhythm_type === 'set_days') {
    const days = [...h.weekdays].sort((a, b) => a - b);
    if (days.join(',') === '1,2,3,4,5') return 'Weekdays';
    return days.map((d) => WEEKDAY_NAMES[d - 1]).join(', ');
  }
  return 'Every day';
}
