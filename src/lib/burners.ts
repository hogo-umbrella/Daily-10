// Projects as a front burner and a back burner (docs/11-burners.md, option 5 "a path and a
// shelf"). Pure rules only, tested in __tests__/burners.test.ts.
//
// Storage (docs/12-burners-impact.md, risk 2): no new words in the data. The front burner is a
// project with status 'active', the back burner is 'parked', a closed project is 'done'. Older
// TestFlight builds understand these words, so they keep working next to this one.
import { daysBetween, formatShortDay } from './dates';
import { fillLine, OKIDO_LIMITS } from './okido';
import { numberWord } from './okidoToday';

export type BurnerStatus = 'active' | 'parked' | 'done';
export type BurnerProject = { id: string; status: BurnerStatus; updated_at: string; created_at?: string };
export type BurnerStep = { id: string; done: boolean; position: number; text: string };

/**
 * The one-time move (MIGRATION_11): every project last changed before this moment goes to the
 * back burner. A project changed after it (a front burner chosen on a device that already has
 * this version) is left alone, so a device that updates late cannot undo that choice.
 * A moved row gets its own change time plus one millisecond: just newer than the copy it came
 * from, so the move reaches every device, and older than any other real change (a rename, a
 * close, a new front burner), so it never undoes one. Running it twice changes nothing.
 * Never set this to a time that is still to come: the move runs after every sync.
 */
export const BURNER_MOVE_CUTOFF = '2026-12-18T19:30:00.000Z';

/** Would the one-time move park this project? (Mirrors the SQL in MIGRATION_11.) */
export function movesToBack(p: Pick<BurnerProject, 'status' | 'updated_at'>, cutoff = BURNER_MOVE_CUTOFF): boolean {
  return p.status === 'active' && p.updated_at < cutoff;
}

const oneMsLater = (iso: string) => new Date(Date.parse(iso) + 1).toISOString();

/** The project rows after the one-time move (for tests and to reason about it). */
export function applyBurnerMove<T extends BurnerProject>(projects: T[], cutoff = BURNER_MOVE_CUTOFF): T[] {
  return projects.map((p) => (movesToBack(p, cutoff) ? { ...p, status: 'parked' as const, updated_at: oneMsLater(p.updated_at) } : p));
}

// ---------- one front burner ----------

/** Every project on the front burner, the most recently changed first (normally zero or one). */
export function frontProjects<T extends BurnerProject>(projects: T[]): T[] {
  return projects
    .filter((p) => p.status === 'active')
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : a.id < b.id ? -1 : 1));
}

/** The front burner. With two (an older build, or two devices at once) the latest change shows until the owner chooses. */
export function frontOf<T extends BurnerProject>(projects: T[]): T | null {
  return frontProjects(projects)[0] ?? null;
}

/** Two or more projects ended up in front: Okido asks once which one stays. */
export function hasTwoFronts(projects: BurnerProject[]): boolean {
  return frontProjects(projects).length > 1;
}

/** The back burner: parked titles, oldest first (a new title lands at the end). */
export function backBurner<T extends BurnerProject>(projects: T[]): T[] {
  return projects
    .filter((p) => p.status === 'parked')
    .sort((a, b) => ((a.created_at ?? '') < (b.created_at ?? '') ? -1 : (a.created_at ?? '') > (b.created_at ?? '') ? 1 : 0));
}

/**
 * Bringing one project to the front (Start, Swap, "Put on the front burner", "Keep this one"):
 * every other front burner goes to the back, this one to the front. Returns the changes to make;
 * nothing for a project that is already where it should be.
 */
export function bringForwardPlan(projects: BurnerProject[], id: string): { id: string; status: 'active' | 'parked' }[] {
  const target = projects.find((p) => p.id === id);
  if (!target || target.status === 'done') return [];
  const out: { id: string; status: 'active' | 'parked' }[] = projects
    .filter((p) => p.status === 'active' && p.id !== id)
    .map((p) => ({ id: p.id, status: 'parked' as const }));
  if (target.status !== 'active') out.push({ id, status: 'active' });
  return out;
}

/** After applying a plan there is at most one front burner (the rule the data layer keeps). */
export function applyPlan<T extends BurnerProject>(projects: T[], plan: { id: string; status: BurnerStatus }[]): T[] {
  const by = new Map(plan.map((c) => [c.id, c.status]));
  return projects.map((p) => (by.has(p.id) ? { ...p, status: by.get(p.id) as BurnerStatus } : p));
}

// ---------- the path ----------

export function orderPath<T extends { position: number }>(steps: T[]): T[] {
  return [...steps].sort((a, b) => a.position - b.position);
}

/** "Next" on the path: the first open to-do in the owner's order. */
export function nextTodo<T extends BurnerStep>(steps: T[]): T | null {
  return orderPath(steps).find((s) => !s.done) ?? null;
}

/** The line under the title: "2 of 7 done · next: Get three quotes", "7 of 7 done". */
export function progressLine(steps: BurnerStep[]): string {
  if (steps.length === 0) return 'No to-dos yet';
  const done = steps.filter((s) => s.done).length;
  const next = nextTodo(steps);
  return next ? `${done} of ${steps.length} done · next: ${next.text}` : `${done} of ${steps.length} done`;
}

/** "Make it next": the to-do moves to the first open place on the path. Returns the new order of ids. */
export function makeNextOrder(steps: BurnerStep[], id: string): string[] {
  const ordered = orderPath(steps);
  const moving = ordered.find((s) => s.id === id);
  const ids = ordered.map((s) => s.id);
  if (!moving || moving.done) return ids;
  const rest = ordered.filter((s) => s.id !== id);
  const firstOpen = rest.findIndex((s) => !s.done);
  const at = firstOpen < 0 ? rest.length : firstOpen;
  const out = rest.map((s) => s.id);
  out.splice(at, 0, id);
  return out;
}

/** Move up / Move down (VoiceOver and the phone browser): one place, never past the ends. */
export function moveInOrder(ids: string[], id: string, delta: -1 | 1): string[] {
  const i = ids.indexOf(id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** The day on the right of a to-do: "today", "Thu" within the coming week, "Thu 24" further out; nothing for a passed day. */
export function pathDayLabel(planned: string | null | undefined, today: string): string | null {
  if (!planned || planned < today) return null;
  if (planned === today) return 'today';
  return daysBetween(today, planned) < 7 ? formatShortDay(planned).split(' ')[0] : formatShortDay(planned);
}

// ---------- words ----------

export const BURNER_TEXT = {
  park: 'Park or finish…',
  addTodo: 'Add a to-do',
  addProject: 'Add a project',
  backBurner: 'Back burner',
  foldAway: 'Fold away',
  shelfNote: 'Just titles. Tap one to put it on the front burner.',
  addBar: 'Just a title. To-dos come when it moves to the front.',
  chooseFromBack: 'Choose from the back burner',
  empty: { title: 'Nothing on the front burner.', subtext: 'Choose one. Its to‑dos come when it is in front.' },
  /** Laptop: the shelf is beside the text, not under it. */
  emptyBeside: { title: 'Nothing on the front burner.', subtext: 'Choose one from the back burner. Its to‑dos come when it is in front.' },
  firstTime: { title: 'Your projects are on the back burner.', subtext: 'Choose one for the front. Its steps come back as to‑dos.' },
  swapPanel: 'One front burner at a time. Swap?',
  todoNote: 'Any to-do can go on a day. The order on the path stays yours.',
  chooseNext: 'Choose your next front burner',
  putFront: 'Put on the front burner',
  notNow: 'Not now',
  closeProject: 'Close this project',
  twoFronts: {
    subtext: 'One front burner at a time. Which one stays? The other waits on the back burner, its to-dos kept.',
    keep: 'Keep this one in front',
  },
  movedLine: 'Projects are on the back burner.',
  movedAction: 'Choose',
  nudgeAction: 'Pick one',
} as const;

/** More than one in front (an older build, another device): "Two projects are in front." */
export function frontsTitle(n: number): string {
  return `${numberWord(n, true)} projects are in front.`;
}

/** "3 projects ›" on the closed shelf. */
export function shelfCount(n: number): string {
  return `${n} ${n === 1 ? 'project' : 'projects'}`;
}

/** Above a project that comes forward with to-dos: "Its 5 steps are back as to-dos." */
export function stepsBackLine(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? 'Its step is back as a to-do.' : `Its ${n} steps are back as to-dos.`;
}

/** "Swap puts Renovation on the back burner. Its to-dos are kept for when it comes back." */
export function swapNote(frontName: string): string {
  return `Swap puts ${frontName} on the back burner. Its to-dos are kept for when it comes back.`;
}

/** "Renovation is done." / "Seven to-dos, all ticked." */
export function finishedTexts(name: string, n: number): { title: string; subtext: string } {
  return {
    title: `${name} is done.`,
    subtext: n === 1 ? 'One to-do, ticked.' : `${numberWord(n, true)} to-dos, all ticked.`,
  };
}

/** "Renovation is closed. Which one comes forward?" */
export function chooseNextSubtitle(closedName: string | null): string {
  return closedName ? `${closedName} is closed. Which one comes forward?` : 'Which one comes forward?';
}

/** VoiceOver for a to-do on the path: "Get three quotes, to-do 3 of 7, next". */
export function todoA11yLabel(text: string, index: number, count: number, state: { done: boolean; isNext: boolean; day: string | null }): string {
  const parts = [text, `to-do ${index + 1} of ${count}`];
  if (state.done) parts.push('done');
  else if (state.isNext) parts.push('next');
  if (state.day) parts.push(state.day);
  return parts.join(', ');
}

// ---------- weekly review ----------

/** The review's one question about projects (docs/11-burners.md, question 6). */
export const REVIEW_BURNER_TEXT = {
  question: 'Is this still your front burner?',
  keep: 'Keep it',
  swap: 'Swap…',
  swapTitle: 'Which one comes forward?',
  swapOnlyBack: 'Put it on the back burner',
} as const;

/**
 * Does the weekly review ask "Is this still your front burner?", and about which project?
 * Only with exactly one front burner: with none there is nothing to ask, and two in front are
 * settled on Later › Projects (Okido asks there), not in the review.
 */
export function reviewBurnerAsks<T extends BurnerProject>(projects: T[]): T | null {
  const fronts = frontProjects(projects);
  return fronts.length === 1 ? fronts[0] : null;
}

/** "Swap…" in the review: the back-burner titles to choose from (the front itself left out). */
export function reviewSwapOptions<T extends BurnerProject>(projects: T[]): T[] {
  return backBurner(projects);
}

// ---------- Today ----------

export type NudgeFacts = {
  /** Today's card is on screen. */
  isToday: boolean;
  /** The front burner's name, or null without one. */
  front: string | null;
  /** Its open to-dos. */
  openTodos: number;
  /** A task linked to one of its to-dos is on today's card (done or not). */
  linkedOnToday: boolean;
  /** × was used today. */
  hiddenToday: boolean;
};

/** Okido's quiet nudge: "Renovation isn't on today." (shortened with … so it never wraps). */
export function nudgeLine(f: NudgeFacts): string | null {
  if (!f.isToday || !f.front || f.openTodos <= 0 || f.linkedOnToday || f.hiddenToday) return null;
  return fillLine('{project} isn’t on today.', { project: f.front }, OKIDO_LIMITS.withAction - 4);
}

export type MovedFacts = {
  /** Projects that were waiting when the one-time move ran (0: nothing to say). */
  movedCount: number;
  /** The first day the line was shown (null: not yet). */
  firstShownDay: string | null;
  /** Choose was used. */
  chosen: boolean;
  today: string;
  isToday: boolean;
  /** A front burner was chosen meanwhile (here or on another device). */
  hasFront: boolean;
};

/** The one-time Today line "Projects are on the back burner.": only on the first day, gone after Choose. */
export function movedLineShows(f: MovedFacts): boolean {
  if (!f.isToday || f.movedCount <= 0 || f.chosen || f.hasFront) return false;
  return f.firstShownDay == null || f.firstShownDay === f.today;
}
