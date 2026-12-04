// Pure rules for Today and Next: one highlight per day, the midnight carry-over,
// the one-week bundle on Next, and the order of a day's lines.
import { daysBetween, formatDayTitle, fromDateKey } from './dates';
import type { RepeatRuleShape, Task } from './types';

// ---------- One highlight per day ----------

type HighlightTask = Pick<Task, 'id' | 'text' | 'choice_text' | 'is_highlight' | 'date' | 'deleted_at'>;

export type HighlightCheck =
  | { ok: true }
  | { ok: false; conflict: HighlightTask; message: string };

/**
 * May this task become the day's highlight? At most one highlight per day; a second
 * one is refused with the message from the spec. Turning a highlight off is always fine.
 */
export function checkHighlight(dayTasks: HighlightTask[], taskId: string, dateKey: string): HighlightCheck {
  const other = dayTasks.find((t) => t.is_highlight && t.id !== taskId && !t.deleted_at);
  if (!other) return { ok: true };
  return { ok: false, conflict: other, message: highlightMessage(dateKey, displayText(other)) };
}

/** "<Day> already has a highlight: <name>. One highlight a day." */
export function highlightMessage(dateKey: string, name: string): string {
  const day = formatDayTitle(fromDateKey(dateKey)).split(' ')[0];
  const dayName: Record<string, string> = {
    Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday',
    Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday',
  };
  return `${dayName[day]} already has a highlight: ${name}. One highlight a day.`;
}

export function displayText(t: Pick<Task, 'text' | 'choice_text'>): string {
  return t.choice_text ?? t.text;
}

// ---------- Midnight ----------

/**
 * Copies of these repeat rules are simply dropped when missed at midnight:
 * "every day" and "every weekday" (Monday to Friday). Every other rhythm moves to Next.
 */
export function isDroppedWhenMissed(rule: RepeatRuleShape): boolean {
  if (rule.interval !== 1) return false;
  if (rule.unit === 'day') return true;
  if (rule.unit === 'week') {
    const wd = [...rule.weekdays].sort().join(',');
    return wd === '1,2,3,4,5';
  }
  return false;
}

export type MidnightTask = Pick<
  Task,
  'id' | 'list' | 'date' | 'done' | 'habit_id' | 'repeat_rule_id' | 'deleted_at' | 'skipped'
>;

export type MidnightPlan = {
  /** Ordinary open tasks (and missed copies of other rhythms): go to Next, labelled with their day. */
  toNext: { id: string; came_from_date: string }[];
  /** Missed copies of "every day" / "every weekday" tasks: dropped. */
  drop: string[];
  /** Open habit lines stay on their day as missed: nothing to do, listed for clarity. */
  missedHabits: string[];
};

/**
 * What happens at midnight, worked out for every day before `today`
 * (run when the app opens or comes back to the foreground).
 */
export function planMidnight(
  tasks: MidnightTask[],
  today: string,
  ruleOf: (ruleId: string) => RepeatRuleShape | undefined = () => undefined,
): MidnightPlan {
  const plan: MidnightPlan = { toNext: [], drop: [], missedHabits: [] };
  for (const t of tasks) {
    if (t.list !== 'day' || !t.date || t.date >= today) continue;
    if (t.done || t.deleted_at) continue;
    if (t.habit_id) {
      plan.missedHabits.push(t.id);
      continue;
    }
    if (t.repeat_rule_id) {
      const rule = ruleOf(t.repeat_rule_id);
      if (rule && isDroppedWhenMissed(rule)) {
        plan.drop.push(t.id);
        continue;
      }
    }
    plan.toNext.push({ id: t.id, came_from_date: t.date });
  }
  return plan;
}

// ---------- Next: the one-week bundle ----------

/** A task on Next is bundled when it came from a day more than seven days ago. */
export function isInWeekBundle(cameFromDate: string | null, today: string): boolean {
  if (!cameFromDate) return false;
  return daysBetween(cameFromDate, today) > 7;
}

export function splitNext<T extends { came_from_date: string | null }>(
  tasks: T[],
  today: string,
): { main: T[]; bundle: T[] } {
  const main: T[] = [];
  const bundle: T[] = [];
  for (const t of tasks) (isInWeekBundle(t.came_from_date, today) ? bundle : main).push(t);
  return { main, bundle };
}

// ---------- Order of lines on a day ----------

/** Default order for a new day: habits in their set order, then repeating tasks, then other tasks. */
export function defaultDayOrder<
  T extends Pick<Task, 'habit_id' | 'repeat_rule_id' | 'position'> & { habitPosition?: number },
>(tasks: T[]): T[] {
  const rank = (t: T) => (t.habit_id ? 0 : t.repeat_rule_id ? 1 : 2);
  return [...tasks].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    if (a.habit_id && b.habit_id) return (a.habitPosition ?? 0) - (b.habitPosition ?? 0);
    return a.position - b.position;
  });
}

/** Move one item from index `from` to index `to`; the others make room. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length) return items;
  const out = [...items];
  const [it] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(to, out.length)), 0, it);
  return out;
}
