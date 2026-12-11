// Feedback round 1, item 4: habit lines and repeating tasks ("recurring lines") always sit at the
// top of a day, in one order the owner sets by dragging. That order is remembered per habit and
// per repeat rule (card_order) and used for every day from then on. One-off tasks follow below.

export type RecurringTemplate = {
  /** "h:<habit id>" or "r:<repeat rule id>". */
  key: string;
  cardOrder: number | null;
  kind: 'habit' | 'rule';
  /** Habit position (Menu order); 0 for rules. */
  position: number;
  createdAt: string;
};

type LineRefs = { habit_id: string | null; repeat_rule_id: string | null };

/** The recurring key of a line, or null for a one-off task. */
export function recurringKey(t: LineRefs): string | null {
  if (t.habit_id) return `h:${t.habit_id}`;
  if (t.repeat_rule_id) return `r:${t.repeat_rule_id}`;
  return null;
}

/**
 * All recurring keys in card order. Ones with a stored order come first, by that order. Ones
 * without (never dragged yet, or new since the last drag) follow: habits before repeating tasks,
 * habits in their Menu order, then oldest first. So until the first drag the order is the old
 * one, and something new lands last.
 */
export function recurringOrder(templates: RecurringTemplate[]): string[] {
  return [...templates]
    .sort((a, b) => {
      const ao = a.cardOrder ?? Number.POSITIVE_INFINITY;
      const bo = b.cardOrder ?? Number.POSITIVE_INFINITY;
      if (ao !== bo) return ao - bo;
      if (a.kind !== b.kind) return a.kind === 'habit' ? -1 : 1;
      if (a.position !== b.position) return a.position - b.position;
      return a.createdAt.localeCompare(b.createdAt);
    })
    .map((t) => t.key);
}

/**
 * A day's lines in order: recurring lines first, in card order; then one-off tasks, keeping the
 * order they are given in. A recurring line whose template is unknown goes last of the group.
 */
export function orderDay<T extends LineRefs>(lines: T[], order: string[]): T[] {
  const rank = new Map(order.map((k, i) => [k, i]));
  const recurring: { t: T; r: number; i: number }[] = [];
  const others: T[] = [];
  lines.forEach((t, i) => {
    const k = recurringKey(t);
    if (k) recurring.push({ t, r: rank.get(k) ?? Number.POSITIVE_INFINITY, i });
    else others.push(t);
  });
  recurring.sort((a, b) => (a.r !== b.r ? a.r - b.r : a.i - b.i));
  return [...recurring.map((x) => x.t), ...others];
}

/**
 * After a drag: recurring lines first (a one-off dropped among them snaps back below the group,
 * a recurring line dropped among the one-offs goes back to the end of the group), each part in
 * the order the drag left it.
 */
export function recurringFirst<T extends LineRefs>(lines: T[]): T[] {
  return [...lines.filter((t) => recurringKey(t)), ...lines.filter((t) => !recurringKey(t))];
}

/**
 * The new card order after the owner put some recurring lines in a new order on one day. The
 * keys on that day take the places those same keys had in the full order, in their new order;
 * keys not on that day keep their place.
 */
export function mergeOrder(full: string[], dayOrder: string[]): string[] {
  const onDay = new Set(dayOrder);
  const extra = dayOrder.filter((k) => !full.includes(k));
  const base = [...full, ...extra];
  let next = 0;
  return base.map((k) => (onDay.has(k) ? dayOrder[next++] : k));
}
