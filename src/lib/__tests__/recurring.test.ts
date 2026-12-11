import { mergeOrder, orderDay, recurringFirst, recurringKey, recurringOrder, type RecurringTemplate } from '../recurring';

const line = (id: string, kind?: 'h' | 'r', ref = id) => ({
  id,
  habit_id: kind === 'h' ? ref : null,
  repeat_rule_id: kind === 'r' ? ref : null,
});
const tpl = (key: string, over: Partial<RecurringTemplate> = {}): RecurringTemplate => ({
  key,
  cardOrder: null,
  kind: key.startsWith('h:') ? 'habit' : 'rule',
  position: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  ...over,
});

describe('recurring lines (feedback 1, item 4)', () => {
  it('keys: habit, repeating task, one-off', () => {
    expect(recurringKey(line('sport', 'h'))).toBe('h:sport');
    expect(recurringKey(line('prep', 'r'))).toBe('r:prep');
    expect(recurringKey(line('milk'))).toBeNull();
  });

  it('before any drag: habits in Menu order, then repeating tasks (the old order)', () => {
    const order = recurringOrder([
      tpl('r:prep'),
      tpl('h:workout', { position: 1 }),
      tpl('h:sport', { position: 0 }),
    ]);
    expect(order).toEqual(['h:sport', 'h:workout', 'r:prep']);
  });

  it('a stored order wins; new ones without an order go last', () => {
    const order = recurringOrder([
      tpl('h:sport', { cardOrder: 2 }),
      tpl('h:workout', { cardOrder: 1 }),
      tpl('r:prep', { cardOrder: 0 }),
      tpl('r:new', { createdAt: '2026-12-11T00:00:00.000Z' }),
      tpl('h:new'),
    ]);
    expect(order).toEqual(['r:prep', 'h:workout', 'h:sport', 'h:new', 'r:new']);
  });

  it('a day: recurring lines first in card order, one-offs below in their own order', () => {
    const lines = [line('milk'), line('sport', 'h'), line('call'), line('prep', 'r'), line('workout', 'h')];
    const out = orderDay(lines, ['r:prep', 'h:workout', 'h:sport']);
    expect(out.map((l) => l.id)).toEqual(['prep', 'workout', 'sport', 'milk', 'call']);
  });

  it('after a drag, a one-off above the group snaps back below it', () => {
    const dragged = [line('milk'), line('prep', 'r'), line('workout', 'h'), line('call')];
    expect(recurringFirst(dragged).map((l) => l.id)).toEqual(['prep', 'workout', 'milk', 'call']);
  });

  it('after a drag, a recurring line dropped among one-offs goes back to the group', () => {
    const dragged = [line('prep', 'r'), line('milk'), line('workout', 'h')];
    expect(recurringFirst(dragged).map((l) => l.id)).toEqual(['prep', 'workout', 'milk']);
  });

  it('the new order is remembered for lines that are not on the dragged day', () => {
    // Full order: Sport, Read (not due today), 7min workout, Daily Prep.
    const full = ['h:sport', 'h:read', 'h:workout', 'r:prep'];
    // Today the owner drags into Daily Prep, 7min workout, Sport.
    const out = mergeOrder(full, ['r:prep', 'h:workout', 'h:sport']);
    expect(out).toEqual(['r:prep', 'h:read', 'h:workout', 'h:sport']);
    // Tomorrow, with Read due as well, the three keep the dragged order.
    const tomorrow = orderDay([line('sport', 'h'), line('read', 'h'), line('workout', 'h'), line('prep', 'r')], out);
    expect(tomorrow.map((l) => l.id)).toEqual(['prep', 'read', 'workout', 'sport']);
  });

  it('merge adds keys that were not in the full order at the end', () => {
    expect(mergeOrder(['h:a'], ['r:b', 'h:a'])).toEqual(['r:b', 'h:a']);
  });
});
