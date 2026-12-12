// Okido in the weekly review (phase 5; design/okido/okido-lines.json, items 16 and A7).
// Pure rules only.
import { fillLine, OKIDO_LIMITS, type OkidoMood } from './okido';
import { numberWord } from './okidoToday';
import type { Colour } from './review';

/** Item A7: the mood follows the ring's colour (on track, a bit behind, behind). */
export function weekReviewedMood(colour: Colour): OkidoMood {
  return colour === 'green' ? 'happy' : colour === 'orange' ? 'calm' : 'sad';
}

/** Item A7: title and subtext. Only a good week has a subtext. */
export function weekReviewedText(mood: OkidoMood): { title: string; subtext: string | null } {
  return { title: 'Week reviewed', subtext: mood === 'happy' ? 'A good week.' : null };
}

export type HabitNudge = { habitId: string; done: number; planned: number; lower: number; text: string };

/**
 * Item 16: the habit done on the smallest share of its planned days, when that share is
 * under half. Suggests one more day than were done, always below planned; nothing when no
 * lower number fits. Ties: the first in the review's order.
 */
export function pickHabitNudge(rows: { habitId: string; done: number; planned: number }[]): HabitNudge | null {
  let lowest: { habitId: string; done: number; planned: number } | null = null;
  for (const r of rows) {
    if (r.planned <= 0) continue;
    if (!lowest || r.done / r.planned < lowest.done / lowest.planned) lowest = r;
  }
  if (!lowest || lowest.done * 2 >= lowest.planned) return null;
  const lower = Math.min(lowest.done + 1, lowest.planned - 1);
  if (lower < 1 || lower >= lowest.planned) return null;
  const text = fillLine(
    lower === 1 ? '{done} of {planned}. Try {lower} day?' : '{done} of {planned}. Try {lower} days?',
    { done: numberWord(lowest.done, true), planned: numberWord(lowest.planned), lower: numberWord(lower) },
    OKIDO_LIMITS.withAction,
  );
  return { habitId: lowest.habitId, done: lowest.done, planned: lowest.planned, lower, text };
}
