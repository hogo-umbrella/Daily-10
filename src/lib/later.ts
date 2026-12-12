// Pure rules for the Later tab: labels on Next, the one-week bundle row and its wait times,
// project cards (ten lines, only the next open step can go to a day, max three active).
import { addDays, daysBetween, formatShortDay } from './dates';

/** At most three active project cards. */
export const MAX_ACTIVE_PROJECTS = 3;

export type ProjectStatus = 'active' | 'parked' | 'done';
export type StepLike = { id: string; done: boolean; position: number };

// ---------- Next ----------

/** "from Mon 15" for midnight arrivals; hand-added tasks carry no label. */
export function fromLabel(cameFromDate: string | null): string | null {
  return cameFromDate ? `from ${formatShortDay(cameFromDate)}` : null;
}

/** The small label on a task Claude added. */
export function sourceLabel(source: string | null | undefined): string | null {
  return source === 'claude' ? 'from Claude' : null;
}

/** Right side of a Later row: the label and, for a repeating task, its short rhythm. */
export function rowNote(label: string | null, rhythm: string | null | undefined, source?: string | null): string | null {
  const parts = [sourceLabel(source), label, rhythm].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** The bundle row on top of Next: "3 tasks waiting over a week". */
export function bundleLabel(n: number): string {
  return `${n} ${n === 1 ? 'task' : 'tasks'} waiting over a week`;
}

/** How long a task has waited on Next, for the review list: "2 weeks", "3 months". */
export function waitLabel(cameFromDate: string, today: string): string {
  const days = Math.max(0, daysBetween(cameFromDate, today));
  if (days < 7) return days === 1 ? '1 day' : `${days} days`;
  if (days < 63) {
    const w = Math.floor(days / 7);
    return w === 1 ? '1 week' : `${w} weeks`;
  }
  const m = Math.floor(days / 30);
  return m === 1 ? '1 month' : `${m} months`;
}

/** Where a task sits, for the Later task sheet: "On Next, from Tue 16", "On Someday". */
export function laterPlaceText(list: 'next' | 'someday', cameFromDate: string | null): string {
  const name = list === 'next' ? 'Next' : 'Someday';
  const from = list === 'next' ? fromLabel(cameFromDate) : null;
  return from ? `On ${name}, ${from}` : `On ${name}`;
}

// ---------- Project cards ----------

/** Steps in card order. */
export function orderSteps<T extends StepLike>(steps: T[]): T[] {
  return [...steps].sort((a, b) => a.position - b.position);
}

/** The next open step: the first step on the card that is not done. */
export function firstOpenStep<T extends StepLike>(steps: T[]): T | null {
  return orderSteps(steps).find((s) => !s.done) ?? null;
}

/** Only the next open step can go to a day. */
export function canPlanStep(steps: StepLike[], stepId: string): boolean {
  return firstOpenStep(steps)?.id === stepId;
}

/** A new card starts active, or parked when three cards are already active. */
export function newProjectStatus(activeCount: number): ProjectStatus {
  return activeCount >= MAX_ACTIVE_PROJECTS ? 'parked' : 'active';
}

/** A parked card can become active only while fewer than three are active. */
export function canActivate(activeCount: number): boolean {
  return activeCount < MAX_ACTIVE_PROJECTS;
}

/** “Website: new photos” and its 5 steps will be removed. */
export function deleteProjectText(name: string, stepCount: number): string {
  if (stepCount === 0) return `“${name}” will be removed.`;
  return `“${name}” and its ${stepCount} ${stepCount === 1 ? 'step' : 'steps'} will be removed.`;
}

/** Okido 8 and the card: "by Fri 31 Jul". A date key is shown as a day; older free text as typed. */
export function byWhenLabel(byWhen: string | null, formatDay: (key: string) => string): string | null {
  if (!byWhen) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(byWhen) ? `by ${formatDay(byWhen)}` : `by ${byWhen}`;
}

/** Day chips for "Pick a day": today and the next two weeks. */
export function pickDayOptions(today: string, count = 14): { key: string; label: string }[] {
  return Array.from({ length: count }, (_, i) => {
    const key = addDays(today, i);
    return { key, label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatShortDay(key) };
  });
}
