import { isRecordKind, outgoingChange, planApply, planApplySimple, RECORD_KINDS, sortRecords, type SyncRow } from '../sync';

const task = (over: Partial<SyncRow> = {}): SyncRow => ({
  id: 't1', created_at: '2026-12-01T08:00:00.000Z', updated_at: '2026-12-01T08:00:00.000Z', text: 'Read 20 min',
  list: 'day', date: '2026-12-12', position: 0, is_highlight: 0, done: 0, done_at: null, came_from_date: null,
  habit_id: 'h1', choice_text: null, skipped: 0, repeat_rule_id: null, occurrence_date: null, project_step_id: null,
  deleted_at: null, source: 'owner', ...over,
});

describe('syncing everything', () => {
  it('lists every table that holds the owner’s things, parents before children', () => {
    expect(RECORD_KINDS.indexOf('resolution')).toBeLessThan(RECORD_KINDS.indexOf('habit'));
    expect(RECORD_KINDS.indexOf('habit')).toBeLessThan(RECORD_KINDS.indexOf('habit_change'));
    expect(RECORD_KINDS.indexOf('project')).toBeLessThan(RECORD_KINDS.indexOf('project_step'));
    expect(RECORD_KINDS.indexOf('repeat_rule')).toBeLessThan(RECORD_KINDS.indexOf('repeat_exception'));
    expect(RECORD_KINDS).toContain('reminder');
    expect(RECORD_KINDS).toContain('milestone');
    expect(isRecordKind('opened_day')).toBe(false);
    expect(isRecordKind('task')).toBe(false);
  });

  it('sorts server records so a row comes after the row it points to', () => {
    const rows = [
      { table: 'habit', id: 'h1', updated_at: 'b', deleted_at: null },
      { table: 'project_step', id: 's1', updated_at: 'b', deleted_at: null },
      { table: 'resolution', id: 'r1', updated_at: 'a', deleted_at: null },
      { table: 'project', id: 'p1', updated_at: 'a', deleted_at: null },
    ];
    expect(sortRecords(rows).map((r) => r.id)).toEqual(['r1', 'h1', 'p1', 's1']);
  });

  it('keeps a task’s habit link during a full sync, even before the habit has arrived', () => {
    const base = { updatedAt: () => undefined, pending: new Set<string>(), habitIds: new Set<string>(), ruleIds: new Set<string>(), stepIds: new Set<string>() };
    expect((planApply([task()], { ...base, keepLinks: true })[0].row as SyncRow).habit_id).toBe('h1');
    expect((planApply([task()], base)[0].row as SyncRow).habit_id).toBeNull();
  });

  it('applies records like birthdays: newer wins, a waiting change goes first, deletions remove', () => {
    const r = (id: string, at: string, deleted: string | null = null) => ({ table: 'habit', id, updated_at: at, deleted_at: deleted });
    const local: Record<string, string> = { a: '2026-12-02', b: '2026-12-02', c: '2026-12-01' };
    const acts = planApplySimple([r('a', '2026-12-03'), r('b', '2026-12-01'), r('c', '2026-12-05', '2026-12-05'), r('d', '2026-12-01'), r('e', '2026-12-09')], {
      updatedAt: (id) => local[id],
      pending: new Set(['e']),
    });
    expect(acts.map((x) => `${x.kind}:${'id' in x ? x.id : x.row.id}`)).toEqual(['update:a', 'delete:c', 'insert:d']);
  });

  it('sends a record as the phone’s row with its table, and a deletion as gone', () => {
    const row = { id: 'h1', created_at: 'x', updated_at: 'y', card_text: 'Read' };
    expect(outgoingChange('habit', 'h1', row, 'now')).toEqual({ ...row, table: 'habit', deleted_at: null });
    expect(outgoingChange('habit', 'h1', null, 'now')).toEqual({ table: 'habit', id: 'h1', updated_at: 'now', gone: true });
  });
});
