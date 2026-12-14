// Projects for Claude (docs/11-burners.md, docs/08-claude-integration.md): list_projects and
// add_project, and the round trip of a title Claude adds through the phone's own database.
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
// The phone's own code: its tables and its burner rules.
import { MIGRATIONS } from '../../src/data/schema';
import { backBurner, frontProjects, type BurnerProject } from '../../src/lib/burners';
import { planApplySimple } from '../../src/lib/sync';
import { claudeProjectRecord, planAddProject, sameProject, splitBurners } from '../src/rules.js';
import { addClaudeProject, listBurners, listProjectRecords, pullSince, pushChanges } from '../src/store.js';
import { testDb } from './helpers.js';

const project = (id: string, name: string, status: string, updated_at = '2026-12-01T00:00:00.000Z') => ({
  table: 'project',
  id,
  created_at: updated_at,
  updated_at,
  name,
  by_when: null,
  status,
});
const step = (id: string, project_id: string, position: number, text: string, done = 0, planned_date: string | null = null) => ({
  table: 'project_step',
  id,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  project_id,
  position,
  text,
  done,
  planned_date,
  done_at: null,
});

/** The phone's database (its real migrations) in memory, and how the phone applies record rows. */
function phoneDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  for (const m of MIGRATIONS) raw.exec(m);
  const columns = (table: string) => (raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((r) => r.name);
  /** As src/data/sync.ts applyRecords: last write wins, unknown columns left out. */
  const apply = (table: string, rows: Record<string, unknown>[]) => {
    const have = columns(table);
    const actions = planApplySimple(rows as never[], {
      updatedAt: (id) => (raw.prepare(`SELECT updated_at FROM ${table} WHERE id = ?`).get(id) as { updated_at: string } | undefined)?.updated_at,
      pending: new Set(),
    });
    for (const a of actions) {
      if (a.kind === 'delete') continue;
      const row = a.row as Record<string, unknown>;
      const cols = have.filter((c) => c in row);
      const sets = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
      raw
        .prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET ${sets}`)
        .run(...cols.map((c) => (row[c] ?? null) as string | number | null));
    }
  };
  const projects = () => raw.prepare('SELECT * FROM project').all() as unknown as (BurnerProject & { name: string })[];
  return { raw, columns, apply, projects };
}

describe('the rules', () => {
  it('a title: one line, not empty, under 200 characters', () => {
    expect(planAddProject('  Garden   shed ')).toEqual({ ok: true, name: 'Garden shed' });
    expect(planAddProject('   ').ok).toBe(false);
    expect(planAddProject(42).ok).toBe(false);
    expect(planAddProject('x'.repeat(201)).ok).toBe(false);
  });
  it('the same title on either burner, case ignored; a closed one does not count', () => {
    const ps = [
      { name: 'Renovation', status: 'active' as const },
      { name: 'Garden shed', status: 'parked' as const },
      { name: 'Old thing', status: 'done' as const },
    ];
    expect(sameProject('renovation', ps)?.name).toBe('Renovation');
    expect(sameProject('GARDEN  SHED', ps)?.name).toBe('Garden shed');
    expect(sameProject('old thing', ps)).toBeNull();
  });
  it('front first (latest change), back oldest first: the same as the phone', () => {
    const ps = [
      { id: 'a', status: 'parked' as const, created_at: '2', updated_at: '9' },
      { id: 'b', status: 'active' as const, created_at: '1', updated_at: '3' },
      { id: 'c', status: 'parked' as const, created_at: '1', updated_at: '1' },
      { id: 'd', status: 'active' as const, created_at: '1', updated_at: '5' },
    ];
    const s = splitBurners(ps);
    expect(s.front.map((p) => p.id)).toEqual(frontProjects(ps).map((p) => p.id));
    expect(s.back.map((p) => p.id)).toEqual(backBurner(ps).map((p) => p.id));
  });
  it('the record has exactly the phone’s project columns (plus source for the server)', () => {
    const phone = phoneDb();
    const rec = claudeProjectRecord('x', 'Tax archive', '2026-12-15T09:00:00.000Z');
    const { source, ...cols } = rec;
    expect(source).toBe('claude');
    expect(Object.keys(cols).sort()).toEqual(phone.columns('project').sort());
    expect(rec.status).toBe('parked');
  });
});

describe('in the database', () => {
  it('list_projects: the front burner with its to-dos in order, the back-burner titles; closed and deleted left out', async () => {
    const db = await testDb();
    await pushChanges(db, [
      project('p1', 'Renovation', 'active'),
      project('p2', 'Garden shed', 'parked', '2026-11-01T00:00:00.000Z'),
      project('p3', 'Done one', 'done'),
      project('p4', 'Website relaunch', 'parked', '2026-12-02T00:00:00.000Z'),
      step('s2', 'p1', 1, 'Clear out the old tiles', 1),
      step('s1', 'p1', 0, 'Measure the bathroom', 1),
      step('s3', 'p1', 2, 'Get three quotes', 0, '2026-12-15'),
      step('x1', 'p2', 0, 'Hidden while on the back burner'),
    ]);
    await pushChanges(db, [{ table: 'project', id: 'p4', updated_at: '2026-12-03T00:00:00.000Z', gone: true }]);
    const b = await listBurners(db);
    expect(b.front.map((p) => p.name)).toEqual(['Renovation']);
    expect(b.front[0].todos.map((t) => [t.text, t.done, t.planned_date])).toEqual([
      ['Measure the bathroom', 1, null],
      ['Clear out the old tiles', 1, null],
      ['Get three quotes', 0, '2026-12-15'],
    ]);
    expect(b.back.map((p) => p.name)).toEqual(['Garden shed']);
  });

  it('add_project: a back-burner title from Claude; not twice (any case, also when it is in front)', async () => {
    const db = await testDb();
    await pushChanges(db, [project('p1', 'Renovation', 'active')]);
    const r = await addClaudeProject(db, 'Tax archive', new Date('2026-12-15T09:00:00.000Z'));
    expect(r).toMatchObject({ ok: true, created: true, project: { name: 'Tax archive', status: 'parked', source: 'claude', by_when: null } });
    expect(await addClaudeProject(db, 'tax ARCHIVE')).toMatchObject({ ok: true, created: false });
    expect(await addClaudeProject(db, 'renovation')).toMatchObject({ ok: true, created: false, project: { status: 'active' } });
    expect(await addClaudeProject(db, '')).toMatchObject({ ok: false });
    expect((await listProjectRecords(db)).map((p) => p.name).sort()).toEqual(['Renovation', 'Tax archive']);
    // Never steps, never the front.
    expect((await listBurners(db)).front.map((p) => p.name)).toEqual(['Renovation']);
  });

  it('round trip: the phone applies Claude’s title as its own back-burner row; sent back, it stays from Claude', async () => {
    const db = await testDb();
    const r = await addClaudeProject(db, 'Learn Spanish', new Date('2026-12-15T09:00:00.000Z'));
    const id = r.ok ? r.project.id : '';
    const pulled = (await pullSince(db, 0)).records.filter((x) => x.table === 'project');
    expect(pulled).toHaveLength(1);

    const phone = phoneDb();
    phone.apply('project', pulled);
    const rows = phone.projects();
    expect(rows).toEqual([
      { id, created_at: '2026-12-15T09:00:00.000Z', updated_at: '2026-12-15T09:00:00.000Z', name: 'Learn Spanish', by_when: null, status: 'parked' },
    ]);
    expect(backBurner(rows).map((p) => p.name)).toEqual(['Learn Spanish']);
    expect(frontProjects(rows)).toEqual([]);

    // The owner starts it on the phone: the phone sends its row (SELECT *, no source) back.
    phone.raw.prepare(`UPDATE project SET status = 'active', updated_at = '2026-12-16T08:00:00.000Z' WHERE id = ?`).run(id);
    const sent = { ...(phone.raw.prepare('SELECT * FROM project WHERE id = ?').get(id) as object), table: 'project', deleted_at: null };
    await pushChanges(db, [sent]);
    const after = (await listProjectRecords(db)).find((p) => p.id === id);
    expect(after).toMatchObject({ status: 'active', source: 'claude' });
    // A project new from the phone is the owner's, whatever it sends.
    await pushChanges(db, [{ ...project('mine', 'Mine', 'parked'), source: 'claude' }]);
    expect((await listProjectRecords(db)).find((p) => p.id === 'mine')?.source).toBe('owner');
  });
});
