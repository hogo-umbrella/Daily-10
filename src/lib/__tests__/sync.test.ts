import { planApply, syncNote, toBase64Url, type LocalView, type SyncRow } from '../sync';

const row = (over: Partial<SyncRow> = {}): SyncRow => ({
  id: 't1', created_at: '2026-12-05T08:00:00.000Z', updated_at: '2026-12-05T08:00:00.000Z', text: 'Book dentist',
  list: 'next', date: null, position: 0, is_highlight: 0, done: 0, done_at: null, came_from_date: null,
  habit_id: null, choice_text: null, skipped: 0, repeat_rule_id: null, occurrence_date: null,
  project_step_id: null, deleted_at: null, source: 'claude', ...over,
});

const view = (local: Record<string, string> = {}, over: Partial<LocalView> = {}): LocalView => ({
  updatedAt: (id) => local[id],
  pending: new Set(),
  habitIds: new Set(),
  ruleIds: new Set(),
  stepIds: new Set(),
  ...over,
});

describe('planApply (phone side of sync)', () => {
  it('adds a new task from Claude with its source', () => {
    expect(planApply([row()], view())).toEqual([{ kind: 'insert', row: row() }]);
  });
  it('does not add a task that was deleted', () => {
    expect(planApply([row({ deleted_at: '2026-12-05T09:00:00.000Z' })], view())).toEqual([]);
  });
  it('updates when the server copy is as new or newer, keeps the phone copy when newer', () => {
    expect(planApply([row({ updated_at: '2026-12-05T09:00:00.000Z' })], view({ t1: '2026-12-05T08:00:00.000Z' }))[0].kind).toBe('update');
    expect(planApply([row()], view({ t1: '2026-12-05T08:00:00.000Z' }))[0].kind).toBe('update');
    expect(planApply([row()], view({ t1: '2026-12-05T10:00:00.000Z' }))).toEqual([]);
  });
  it('leaves a task alone while the phone has an unsent change to it', () => {
    expect(planApply([row({ updated_at: '2026-12-06T00:00:00.000Z' })], view({ t1: 'x' }, { pending: new Set(['t1']) }))).toEqual([]);
  });
  it('clears links to habits, rules and steps the phone does not have', () => {
    const [a] = planApply([row({ habit_id: 'h1', repeat_rule_id: 'r1', project_step_id: 's1' })], view({}, { habitIds: new Set(['h1']) }));
    expect(a.row).toMatchObject({ habit_id: 'h1', repeat_rule_id: null, project_step_id: null });
  });
  it('anything but claude is the owner\'s', () => {
    const [a] = planApply([row({ source: 'robot' as never })], view());
    expect(a.row.source).toBe('owner');
  });
});

describe('syncNote', () => {
  const now = new Date(2026, 11, 5, 10, 30);
  it('shows an error first, then when it last synced', () => {
    expect(syncNote(null, 'No connection. Will try again.', now)).toBe('No connection. Will try again.');
    expect(syncNote(null, null, now)).toBe('Not synced yet.');
    expect(syncNote(new Date(2026, 11, 5, 10, 29, 30).toISOString(), null, now)).toBe('Synced just now.');
    expect(syncNote(new Date(2026, 11, 5, 9, 5).toISOString(), null, now)).toBe('Synced at 09:05.');
    expect(syncNote(new Date(2026, 11, 3, 9, 5).toISOString(), null, now)).toBe('Synced on 3 December, 09:05.');
  });
});

it('toBase64Url', () => {
  expect(toBase64Url('ab+/cd==')).toBe('ab-_cd');
});
