// Sample habit history for Progress (development only): eleven weeks before the weekly-review
// samples, so the tab, tree rings, strength and runs have something to show ("Sample year:
// 11 weeks" in docs/06-progress.md). Pure, so it can be checked without a database.
import { addDays } from '@/lib/dates';

/** Ticks per week, oldest week first (daily habits 0–7, Sport 0–3). */
export const SAMPLE_WEEKS: Record<string, number[]> = {
  '7-minute workout': [4, 7, 3, 7, 7, 7, 7, 4, 4, 4, 4],
  Sport: [1, 3, 1, 3, 3, 3, 3, 2, 1, 2, 1],
  'Eat healthy': [2, 2, 3, 3, 3, 4, 4, 4, 3, 7, 7],
  'Read 20 min': [2, 3, 3, 4, 4, 4, 4, 4, 4, 3, 1],
  'In bed at 22:00': [3, 3, 4, 4, 4, 4, 5, 4, 4, 5, 5],
};

export const SAMPLE_WEEK_COUNT = 11;

/** Which weekdays (0 = Monday) get the ticks, in this order. */
const SPREAD = [0, 2, 4, 6, 1, 3, 5];

export type SampleLine = { habit: string; date: string; done: boolean };

/**
 * Lines for the eleven weeks that start on `firstMonday`. Daily habits have a line every day;
 * Sport (3 times a week) has a line each day until its third tick that week.
 */
export function sampleHistory(firstMonday: string): SampleLine[] {
  const out: SampleLine[] = [];
  for (const [habit, weeks] of Object.entries(SAMPLE_WEEKS)) {
    weeks.forEach((k, w) => {
      const monday = addDays(firstMonday, w * 7);
      const doneDays = new Set(habit === 'Sport' ? [0, 2, 4].slice(0, k) : SPREAD.slice(0, k));
      let ticks = 0;
      for (let i = 0; i < 7; i++) {
        if (habit === 'Sport' && ticks >= 3) break;
        const done = doneDays.has(i);
        if (done) ticks += 1;
        out.push({ habit, date: addDays(monday, i), done });
      }
    });
  }
  return out;
}
