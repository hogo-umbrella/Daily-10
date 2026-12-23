// Okido on Today (phase 2 and the tips of phase 6; design/okido/okido-lines.json).
// Pure rules: which one line shows under the Today card, or the "All n done" Okido instead.
// A3 ("due tomorrow") is never built (owner, 12 Dec 2026).
import { fillLine, OKIDO_LIMITS, type OkidoMood } from './okido';

/**
 * today_line_priority without A3 (skipped), A1 and the first-days tips (5) (dropped by the owner, 12 Dec 2026).
 * Front and back burner (docs/11-burners.md): 'moved' is the one-time "Projects are on the back
 * burner." (before 1, so the first day shows it), 'fb' the quiet nudge, lowest of all.
 */
export const TODAY_LINE_PRIORITY = ['17', '18', '2', '4', 'moved', '1', 'fb'] as const;
export type TodayLineId = (typeof TODAY_LINE_PRIORITY)[number];

/** Item 4: the app was not opened for this many days or more. */
export const AWAY_DAYS = 3;

const WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
];

/** Numbers in Okido sentences are words up to twelve, digits above ("Three", "two", "13"). */
export function numberWord(n: number, capital = false): string {
  const w = n >= 0 && n <= 12 && Number.isInteger(n) ? WORDS[n] : String(n);
  return capital ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}

export type TodayCardLine = { done: boolean; isHabit: boolean; highlight: boolean; skipped?: boolean };

export type TodayFacts = {
  /** Today's card is on screen (not another day). */
  isToday: boolean;
  /** The lines on today's card. */
  lines: TodayCardLine[];
  /** The ten lines of a card (rules.maxLines). */
  maxLines: number;
  /** 17: yesterday's highlight is open and not on today's card. */
  yesterdayHighlightOpen: boolean;
  /** 18: signed in and the last sync failed. */
  syncFailed: boolean;
  /** 2: open tasks Claude added since the app was last opened (and not yet shown). */
  claudeAdded: number;
  /** 4: whole days between the previous open and today (null when unknown). */
  daysSincePreviousOpen: number | null;
  /** 4: open tasks in Next. */
  nextCount: number;
  /** 4: "Open Next" was already used today. */
  nextSeenToday: boolean;
  /** 5: days since install (0 on the install day; null when unknown). */
  daysSinceInstall: number | null;
  /** The website: tips speak of clicks and keys. */
  web?: boolean;
  /** Open to-dos of the front burner: the highlight is chosen from them (owner, 23 Dec 2026). */
  frontTodos?: number;
  /** The one-time line after the move to the back burner (burners.movedLineShows). */
  projectsMoved?: boolean;
  /** The nudge, already filled in ("Renovation isn’t on today."), or null (burners.nudgeLine). */
  frontBurnerNudge?: string | null;
};

export type TodayLine = {
  id: TodayLineId;
  mood: OkidoMood;
  text: string;
  action: { label: string } | null;
};

export type TodayOkido = { kind: 'line'; line: TodayLine } | { kind: 'allDone'; title: string; subtext: string } | null;

function line(id: TodayLineId, mood: OkidoMood, template: string, values: Record<string, string | number>, label?: string): TodayLine {
  const max = label ? OKIDO_LIMITS.withAction : OKIDO_LIMITS.withoutAction;
  return { id, mood, text: fillLine(template, values, max), action: label ? { label } : null };
}

/** The line for one item, or null when its trigger is not true. */
export function lineFor(id: TodayLineId, f: TodayFacts): TodayLine | null {
  switch (id) {
    case '17':
      return f.yesterdayHighlightOpen ? line('17', 'sad', 'Yesterday’s highlight is open.', {}, 'To today') : null;
    case '18':
      return f.syncFailed ? line('18', 'sad', 'Not synced. Your tasks are safe.', {}, 'Retry') : null;
    case '2':
      if (f.claudeAdded <= 0) return null;
      return f.claudeAdded === 1
        ? line('2', 'calm', 'Claude added a task.', {}, 'Show')
        : line('2', 'calm', 'Claude added {n} tasks.', { n: numberWord(f.claudeAdded) }, 'Show');
    case '4':
      if (f.daysSincePreviousOpen == null || f.daysSincePreviousOpen < AWAY_DAYS) return null;
      if (f.nextCount <= 0 || f.nextSeenToday) return null;
      return line(
        '4',
        'calm',
        f.nextCount === 1 ? '{n} task waited in Next.' : '{n} tasks waited in Next.',
        { n: numberWord(f.nextCount, true) },
        'Open Next',
      );
    case 'moved':
      return f.projectsMoved ? line('moved', 'calm', 'Projects are on the back burner.', {}, 'Choose') : null;
    case 'fb':
      return f.frontBurnerNudge ? { id: 'fb', mood: 'calm', text: f.frontBurnerNudge, action: { label: 'Pick one' } } : null;
    case '1': {
      const hasHighlight = f.lines.some((l) => l.highlight);
      // The highlight comes from the front burner (owner, 23 Dec 2026), so its to-dos count too.
      const pickable = f.lines.some((l) => !l.done && !l.skipped) || (f.frontTodos ?? 0) > 0;
      return !hasHighlight && pickable ? line('1', 'calm', 'No highlight yet.', {}, 'Choose one') : null;
    }
  }
}

/**
 * What Okido shows under today's card: "All n done" when every line is done (no line then),
 * otherwise the first line in the priority order whose trigger is true. Nothing on other days.
 */
export function pickTodayOkido(f: TodayFacts): TodayOkido {
  if (!f.isToday) return null;
  if (f.lines.length > 0 && f.lines.every((l) => l.done)) {
    return {
      kind: 'allDone',
      title: `All ${numberWord(f.lines.length)} done.`,
      subtext: 'Nice day. See you tomorrow.',
    };
  }
  for (const id of TODAY_LINE_PRIORITY) {
    const l = lineFor(id, f);
    if (l) return { kind: 'line', line: l };
  }
  return null;
}

/**
 * The previous day the app was opened, before today, from opened_day rows. A row counts as an
 * open of its own day only when it was written on that day (rows for passed days are written at
 * the next open, rows for days ahead when swiping forward). `localDay` turns opened_at into a day.
 */
export function previousOpenDay(
  rows: { date: string; opened_at: string }[],
  today: string,
  localDay: (iso: string) => string,
): string | null {
  let best: string | null = null;
  for (const r of rows) {
    if (r.date >= today) continue;
    if (localDay(r.opened_at) !== r.date) continue;
    if (!best || r.date > best) best = r.date;
  }
  return best;
}

/**
 * Item 2 "Show": where the tasks Claude added are. One day for all of them: that day;
 * otherwise Next when one of them is there; otherwise the earliest day.
 */
export function claudeShowTarget(places: { list: string; date: string | null }[]): { kind: 'day'; date: string } | { kind: 'next' } | { kind: 'someday' } | null {
  if (!places.length) return null;
  const days = places.filter((p) => p.list === 'day' && p.date).map((p) => p.date as string);
  if (days.length === places.length && new Set(days).size === 1) return { kind: 'day', date: days[0] };
  if (places.some((p) => p.list === 'next')) return { kind: 'next' };
  if (days.length) return { kind: 'day', date: [...days].sort()[0] };
  return { kind: 'someday' };
}

/** Item 6 and A2 decide which toast follows a tick: the highlight one wins. */
export function tickToast(l: { done: boolean; highlight: boolean; isHabit: boolean }): 'highlight' | 'habit' | null {
  if (l.done) return null; // unticking
  if (l.highlight) return 'highlight';
  if (l.isHabit) return 'habit';
  return null;
}

/**
 * "Something else for Hogo…" under the front burner's to-dos (owner, 23 Dec 2026): the open tasks
 * on today's card, in card order. Habits are never for Hogo, and a project's to-do is already in
 * the list above it.
 */
export function otherHighlightChoices<
  T extends { done: boolean; skipped?: boolean; habit_id?: string | null; project_step_id?: string | null },
>(lines: T[]): T[] {
  return lines.filter((l) => !l.done && !l.skipped && !l.habit_id && !l.project_step_id);
}

/** Every project is for Hogo, so only a task outside a project gets the question first. */
export function asksIfHogo(task: { project_step_id?: string | null }): boolean {
  return !task.project_step_id;
}

/** The sheet "Today's highlight". */
export const HIGHLIGHT_PICK = {
  title: 'Today’s highlight',
  from: (project: string) => `From ${project}, your front burner`,
  noTodos: (project: string) => `${project} has no open to-dos.`,
  noFront: 'Nothing on the front burner.',
  addTodo: 'Add a to-do…',
  chooseProject: 'Choose a project…',
  other: 'Something else for Hogo…',
  otherTitle: 'Something else for Hogo',
  otherSubtitle: 'From today’s card',
} as const;
