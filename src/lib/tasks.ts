// Pure rules for moving a task (task sheet "Move to", Later swipes) and for Undo.
import { addDays, formatShortDay } from './dates';
import type { Task } from './types';

export type MoveTarget = 'today' | 'tomorrow' | 'next' | 'someday';

/** The fields a move changes. */
export type TaskPatch = Partial<Pick<Task, 'list' | 'date' | 'position' | 'is_highlight' | 'came_from_date'>>;

/**
 * Work out a move:
 * - Tomorrow: the day after the day the task is on (from a list: the day after today).
 * - Today: today's card.
 * - Next / Someday: put there by hand, so no "from …" label.
 * The highlight is per day, so it never travels with the task. The task lands last
 * (`endPosition` is one past the last position on the target).
 */
export function planMove(
  task: Pick<Task, 'list' | 'date'>,
  target: MoveTarget,
  ctx: { today: string; endPosition: number },
): TaskPatch {
  const base = { position: ctx.endPosition, is_highlight: false };
  switch (target) {
    case 'today':
      return { ...base, list: 'day', date: ctx.today, came_from_date: null };
    case 'tomorrow': {
      const from = task.list === 'day' && task.date ? task.date : ctx.today;
      return { ...base, list: 'day', date: addDays(from, 1), came_from_date: null };
    }
    case 'next':
      return { ...base, list: 'next', date: null, came_from_date: null };
    case 'someday':
      return { ...base, list: 'someday', date: null, came_from_date: null };
  }
}

/** Where the task would land, for messages ("Call the bank is on Next"). */
export function moveTargetDate(task: Pick<Task, 'list' | 'date'>, target: MoveTarget, today: string): string | null {
  return planMove(task, target, { today, endPosition: 0 }).date ?? null;
}

/** Apply a patch to a task (returns a new object). */
export function applyPatch<T extends Task>(task: T, patch: Partial<Task>): T {
  return { ...task, ...patch };
}

/** The patch that undoes `patch` on `before`: the old value of every changed field. */
export function undoPatch(before: Task, patch: Partial<Task>): Partial<Task> {
  const out: Partial<Task> = {};
  for (const k of Object.keys(patch) as (keyof Task)[]) {
    (out as Record<string, unknown>)[k] = before[k];
  }
  return out;
}

/** Undo message after a move. */
export function moveMessage(name: string, target: MoveTarget, landedOn: string | null): string {
  switch (target) {
    case 'today':
      return `${name} is on today's card`;
    case 'tomorrow':
      return `${name} moved to ${landedOn ? formatShortDay(landedOn) : 'tomorrow'}`;
    case 'next':
      return `${name} moved to Next`;
    case 'someday':
      return `${name} moved to Someday`;
  }
}
