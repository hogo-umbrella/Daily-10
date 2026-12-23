// Okido in the task sheet (phase 4; design/okido/okido-lines.json, items 11 and 15).
// Pure rules only; the sheet and Today call these.
import { addDays } from './dates';

/** The highlight is for Hogo (owner, 23 Dec 2026): asked for a task that is not a project's to-do. */
export const HIGHLIGHT_ASK = { text: 'Is this one for Hogo?', primary: 'Yes, it is', secondary: 'No' } as const;

/** Item 11: the panel that replaces the "one highlight a day" error. */
export const HIGHLIGHT_SWAP = { text: 'One highlight a day. Swap it?', primary: 'Swap', secondary: 'Keep' } as const;

/** Item 15: from this many earlier moves to tomorrow, Tomorrow asks first. */
export const TOMORROW_NUDGE_FROM = 3;

export const TOMORROW_NUDGE = { primary: 'Make it smaller', secondary: 'Move anyway' } as const;

const ORDINALS = [
  'zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth',
];

/** "fourth" … "twelfth" in words, then digits: "13th", "21st", "22nd", "23rd", "111th". */
export function ordinalWord(n: number, capital = false): string {
  let w: string;
  if (Number.isInteger(n) && n >= 0 && n <= 12) w = ORDINALS[n];
  else {
    const mod100 = Math.abs(n) % 100;
    const mod10 = Math.abs(n) % 10;
    const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : mod10 === 1 ? 'st' : mod10 === 2 ? 'nd' : mod10 === 3 ? 'rd' : 'th';
    w = `${n}${suffix}`;
  }
  return capital ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}

/**
 * Item 15: the sentence when Tomorrow is tapped for a task already moved to tomorrow
 * `movesSoFar` times, or null when it simply moves ("Fourth time to tomorrow." after three).
 */
export function tomorrowNudge(movesSoFar: number | null | undefined): string | null {
  const n = movesSoFar ?? 0;
  if (n < TOMORROW_NUDGE_FROM) return null;
  return `${ordinalWord(n + 1, true)} time to tomorrow.`;
}

/**
 * Item 15 counts every move to tomorrow: the Tomorrow button, and a date picked with Date…
 * that is the day after the day the task was on (from a list: the day after today).
 */
export function isMoveToTomorrow(
  target: string,
  from: { list: string; date: string | null },
  landedOn: string | null,
  today: string,
): boolean {
  if (target === 'tomorrow') return true;
  if (target !== 'date' || !landedOn) return false;
  const base = from.list === 'day' && from.date ? from.date : today;
  return landedOn === addDays(base, 1);
}
