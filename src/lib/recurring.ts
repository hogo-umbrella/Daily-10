// Habit lines and repeating tasks ("recurring lines") start a day at the top, in one order the
// owner sets by dragging. That order is remembered per habit and per repeat rule (card_order) and
// used for every day from then on. One-off tasks start below them, but any line can be dragged
// anywhere on its own day, also between the recurring ones (owner, 24 Dec 2026).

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
 * Puts lines that are new on a day in their place and leaves every other line where it is (the
 * owner may have mixed them). A new recurring line goes right after the recurring line that comes
 * before it in card order, else right before the one that comes after it, else on top. On a day
 * without recurring lines yet that gives the starting order: recurring on top, then the others.
 */
export function placeNew<T extends LineRefs & { id: string }>(lines: T[], order: string[], newIds: string[]): T[] {
  const rank = new Map(order.map((k, i) => [k, i]));
  const rankOf = (t: T) => rank.get(recurringKey(t) ?? '') ?? Number.POSITIVE_INFINITY;
  const isNew = new Set(newIds);
  const out = lines.filter((t) => !isNew.has(t.id) || !recurringKey(t));
  const added = lines
    .filter((t) => isNew.has(t.id) && recurringKey(t))
    .map((t, i) => ({ t, r: rankOf(t), i }))
    .sort((a, b) => (a.r !== b.r ? a.r - b.r : a.i - b.i));
  for (const { t, r } of added) {
    let before = -1;
    let after = -1;
    out.forEach((o, i) => {
      if (!recurringKey(o)) return;
      const ro = rankOf(o);
      if (ro <= r) {
        if (before < 0 || ro >= rankOf(out[before])) before = i;
      } else if (after < 0 || ro < rankOf(out[after])) after = i;
    });
    out.splice(before >= 0 ? before + 1 : Math.max(0, after), 0, t);
  }
  return out;
}

/**
 * A new card order on a day that was already made: the recurring lines swap places among
 * themselves; the one-off tasks between them stay where the owner put them.
 */
export function reseat<T extends LineRefs>(lines: T[], order: string[]): T[] {
  const rank = new Map(order.map((k, i) => [k, i]));
  const rankOf = (t: T) => rank.get(recurringKey(t) ?? '') ?? Number.POSITIVE_INFINITY;
  const sorted = lines
    .filter((t) => recurringKey(t))
    .map((t, i) => ({ t, r: rankOf(t), i }))
    .sort((a, b) => (a.r !== b.r ? a.r - b.r : a.i - b.i));
  let next = 0;
  return lines.map((t) => (recurringKey(t) ? sorted[next++].t : t));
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
