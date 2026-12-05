// Pure rules for Menu → Resolutions and habits (docs/01-product-spec.md → Menu,
// App-Menu.png, App-Resolution-Add.png, App-Resolution-Change.png).
import type { Habit, HabitChoice, RhythmType } from './types';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];

export type ResolutionStatus = 'active' | 'paused' | 'not_this_year';

/** What the habit screen edits. */
export type HabitDraft = {
  card_text: string;
  rhythm_type: RhythmType;
  times_per_week: number;
  /** ISO weekdays 1 = Monday … 7 = Sunday (set days). */
  weekdays: number[];
  needs_choice: boolean;
  choices: HabitChoice[];
};

export function blankHabitDraft(): HabitDraft {
  return { card_text: '', rhythm_type: 'daily', times_per_week: 3, weekdays: [], needs_choice: false, choices: [] };
}

export function draftFromHabit(h: Habit): HabitDraft {
  return {
    card_text: h.card_text,
    rhythm_type: h.rhythm_type,
    times_per_week: h.times_per_week ?? 3,
    weekdays: [...h.weekdays].sort((a, b) => a - b),
    needs_choice: h.needs_choice,
    choices: h.choices.map((c) => ({ ...c })),
  };
}

/** The fields stored for a draft: only the parts its rhythm uses, choices without blanks. */
export function normaliseDraft(d: HabitDraft): HabitDraft {
  const times = Math.min(7, Math.max(1, Math.round(d.times_per_week || 1)));
  return {
    card_text: d.card_text.trim(),
    rhythm_type: d.rhythm_type,
    times_per_week: d.rhythm_type === 'times_per_week' ? times : 0,
    weekdays: d.rhythm_type === 'set_days' ? [...new Set(d.weekdays)].sort((a, b) => a - b) : [],
    needs_choice: d.needs_choice,
    choices: d.choices
      .map((c) => ({ text: c.text.trim(), time: c.time ?? null }))
      .filter((c) => c.text.length > 0),
  };
}

/** Why a draft cannot be saved yet, or null when it can. */
export function draftProblem(d: HabitDraft): string | null {
  const n = normaliseDraft(d);
  if (!n.card_text) return 'Give the habit a name.';
  if (n.rhythm_type === 'set_days' && n.weekdays.length === 0) return 'Pick at least one day.';
  return null;
}

/**
 * The before / after of an edit, for a habit_change row (so progress stays honest after a
 * change). Null when nothing that matters changed.
 */
export function habitChange(before: HabitDraft, after: HabitDraft): { before: HabitDraft; after: HabitDraft } | null {
  const a = normaliseDraft(before);
  const b = normaliseDraft(after);
  return JSON.stringify(a) === JSON.stringify(b) ? null : { before: a, after: b };
}

/** Does the change touch which days the habit is on (so today's and later cards must be redone)? */
export function rhythmChanged(before: HabitDraft, after: HabitDraft): boolean {
  const a = normaliseDraft(before);
  const b = normaliseDraft(after);
  return (
    a.rhythm_type !== b.rhythm_type ||
    a.times_per_week !== b.times_per_week ||
    a.weekdays.join(',') !== b.weekdays.join(',')
  );
}

/** The rhythm on the right of a habit row: "every day", "3 times a week", "5 days a week". */
export function habitRhythmShort(h: Pick<Habit, 'rhythm_type' | 'times_per_week' | 'weekdays'>): string {
  if (h.rhythm_type === 'times_per_week') {
    const n = h.times_per_week ?? 1;
    return n === 1 ? 'once a week' : `${n} times a week`;
  }
  if (h.rhythm_type === 'set_days') {
    const days = [...new Set(h.weekdays)];
    if (days.length >= 7) return 'every day';
    if (days.length === 1) return `every ${WEEKDAY_FULL[days[0] - 1]}`;
    return `${days.length} days a week`;
  }
  return 'every day';
}

/** Label above the card preview on the habit screen. */
export function onCardLabel(d: Pick<HabitDraft, 'rhythm_type' | 'times_per_week'>): string {
  if (d.rhythm_type !== 'times_per_week') return 'On your card';
  const n = Math.min(7, Math.max(1, d.times_per_week));
  if (n === 1) return 'On your card, until the week’s one is done';
  return `On your card, until the week’s ${NUMBER_WORDS[n]} are done`;
}

/** "A resolution, with 2 habits" (Change… sheet). */
export function resolutionSubtitle(habitCount: number): string {
  if (habitCount === 0) return 'A resolution, with no habits yet';
  return `A resolution, with ${habitCount} ${habitCount === 1 ? 'habit' : 'habits'}`;
}

/** "4 December" from a date key or ISO timestamp (local date part). */
export function dayMonthText(dateOrIso: string): string {
  const [, m, d] = dateOrIso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** "2 habits · set aside 4 December" (Not this year list). */
export function setAsideLine(habitCount: number, setAsideAt: string | null): string {
  const habits = `${habitCount} ${habitCount === 1 ? 'habit' : 'habits'}`;
  return setAsideAt ? `${habits} · set aside ${dayMonthText(setAsideAt)}` : habits;
}

/** Text of the "Delete Move?" sheet. */
export function deleteResolutionText(habitCount: number): string {
  if (habitCount === 0) return 'This cannot be undone.';
  if (habitCount === 1) return 'Its habit and every week you ticked it are deleted too. This cannot be undone.';
  return `Its ${habitCount} habits and every week you ticked them are deleted too. This cannot be undone.`;
}

/** "4 resolutions" on the Menu row: everything except those set aside for this year. */
export function resolutionCountText(n: number): string {
  return `${n} ${n === 1 ? 'resolution' : 'resolutions'}`;
}

// ---------- effect of a change on the cards ----------

export type HabitLineState = {
  id: string;
  habit_id: string;
  done: boolean;
  skipped: boolean;
  choice_text: string | null;
  is_highlight: boolean;
  deleted_at: string | null;
};

/** A line nobody has touched yet: it may come and go with the habit's schedule. */
export function isUntouched(l: HabitLineState): boolean {
  return !l.done && !l.skipped && !l.choice_text && !l.is_highlight && !l.deleted_at;
}

/**
 * Habit lines that leave a card (today or later) because their habit is no longer due
 * there: paused, set aside, rhythm changed, or the week's count reached. Lines that were
 * touched (done, chosen, skipped, made the highlight) stay: they happened.
 */
export function linesToRemove(lines: HabitLineState[], dueHabitIds: Set<string>): string[] {
  return lines.filter((l) => !dueHabitIds.has(l.habit_id) && isUntouched(l)).map((l) => l.id);
}

/**
 * Where habit lines that come (back) onto a card that was already opened go: in the habit
 * order, among the habit lines already there (before the first one that comes later in the
 * set order, otherwise after the last habit line). Other lines keep their place.
 */
export function placeNewHabitLines<T extends { id: string; habitPosition?: number }>(kept: T[], newOnes: T[]): T[] {
  const out = [...kept];
  const sorted = [...newOnes].sort((a, b) => (a.habitPosition ?? 0) - (b.habitPosition ?? 0));
  for (const n of sorted) {
    const pos = n.habitPosition ?? 0;
    let at = out.findIndex((t) => t.habitPosition !== undefined && t.habitPosition > pos);
    if (at < 0) at = out.reduce((acc, t, i) => (t.habitPosition !== undefined ? i : acc), -1) + 1;
    out.splice(at, 0, n);
  }
  return out;
}
