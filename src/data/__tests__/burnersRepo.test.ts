// The front and back burner in the database itself (docs/11-burners.md): the one-time move
// (migration 11), one front burner, any to-do on any day, Make it next, Someday → back burner.
import { MIGRATIONS } from '../schema';
import { openTestDb, type TestDb } from '../__testing__/nodeDb';

let mockDb: TestDb;
jest.mock('../db', () => ({
  getDb: () => mockDb,
  nowIso: () => new Date().toISOString(),
  newId: () => `id-${Math.random().toString(16).slice(2)}`,
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const repo = require('../repo') as typeof import('../repo');

const OLD = '2026-11-01T09:00:00.000Z';
/** A moved row: its own change time plus one millisecond. */
const MOVED = '2026-11-01T09:00:00.001Z';
const LATER = '2026-12-20T09:00:00.000Z';

function addProject(db: TestDb, id: string, status: string, updatedAt: string, name = id) {
  db.runSync(
    'INSERT INTO project (id, created_at, updated_at, name, by_when, status) VALUES (?, ?, ?, ?, NULL, ?)',
    id, OLD, updatedAt, name, status,
  );
}
function addStep(db: TestDb, id: string, projectId: string, position: number, done = 0) {
  db.runSync(
    'INSERT INTO project_step (id, created_at, updated_at, project_id, position, text, done) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, OLD, OLD, projectId, position, `Step ${id}`, done,
  );
}
const status = (db: TestDb, id: string) =>
  db.getFirstSync<{ status: string; updated_at: string }>('SELECT status, updated_at FROM project WHERE id = ?', id);

describe('migration 11: the one-time move to the back burner', () => {
  it('parks every active project changed before the cut-off; steps and day tasks are untouched', () => {
    const db = openTestDb(MIGRATIONS.length - 1);
    addProject(db, 'a', 'active', OLD);
    addProject(db, 'b', 'active', OLD);
    addProject(db, 'c', 'parked', OLD);
    addProject(db, 'd', 'done', OLD);
    addProject(db, 'e', 'active', LATER); // chosen on a device that already updated
    addStep(db, 's1', 'a', 0, 1);
    addStep(db, 's2', 'a', 1);
    const steps = JSON.stringify(db.getAllSync('SELECT * FROM project_step ORDER BY id'));
    db.migrate(MIGRATIONS.length - 1);

    expect(status(db, 'a')).toEqual({ status: 'parked', updated_at: MOVED });
    expect(status(db, 'b')?.status).toBe('parked');
    expect(status(db, 'c')).toEqual({ status: 'parked', updated_at: OLD });
    expect(status(db, 'd')).toEqual({ status: 'done', updated_at: OLD });
    expect(status(db, 'e')).toEqual({ status: 'active', updated_at: LATER });
    expect(JSON.stringify(db.getAllSync('SELECT * FROM project_step ORDER BY id'))).toBe(steps);
    // It records that it ran, with the projects that were waiting (not the closed one).
    expect(db.getFirstSync<{ value: string }>("SELECT value FROM app_meta WHERE key = 'burners_moved'")?.value).toBe('4');
  });

  it('running the move again changes nothing', () => {
    const db = openTestDb(MIGRATIONS.length - 1);
    addProject(db, 'a', 'active', OLD);
    db.migrate(MIGRATIONS.length - 1);
    const once = db.getAllSync('SELECT * FROM project');
    db.raw.exec(MIGRATIONS[MIGRATIONS.length - 1]);
    expect(db.getAllSync('SELECT * FROM project')).toEqual(once);
  });

  it('a new install records zero, so no one-time texts', () => {
    mockDb = openTestDb();
    expect(repo.burnersMovedCount()).toBe(0);
    expect(repo.movedPageShows()).toBe(false);
  });

  it('when signed in, the moved projects go in the outbox like any edit', () => {
    const db = openTestDb(MIGRATIONS.length - 1);
    addProject(db, 'a', 'active', OLD);
    db.runSync('DELETE FROM sync_outbox');
    db.runSync("INSERT OR REPLACE INTO sync_state (key, value) VALUES ('on', '1')");
    db.migrate(MIGRATIONS.length - 1);
    const out = db.getAllSync<{ kind: string; row_id: string }>("SELECT kind, row_id FROM sync_outbox WHERE kind = 'project'");
    expect(out.map((o) => o.row_id)).toContain('a');
  });
});

describe('the move again after a sync, and the old phone build meanwhile', () => {
  it('a fresh browser (migration ran on an empty database) parks what arrives from before the cut-off', () => {
    mockDb = openTestDb();
    // Rows as they come from the server: two still in front from before the release, one chosen after it.
    addProject(mockDb, 'old1', 'active', OLD);
    addProject(mockDb, 'old2', 'active', OLD);
    addProject(mockDb, 'new', 'active', LATER);
    expect(repo.repeatBurnerMove()).toBe(2);
    expect(status(mockDb, 'old1')).toEqual({ status: 'parked', updated_at: MOVED });
    expect(status(mockDb, 'new')).toEqual({ status: 'active', updated_at: LATER });
    expect(repo.repeatBurnerMove()).toBe(0);
  });

  it('a project changed on the old build after the cut-off stays as it is; two in front are caught by the two-in-front choice', () => {
    mockDb = openTestDb(MIGRATIONS.length - 1);
    addProject(mockDb, 'untouched', 'active', OLD);
    // The old build after the release: "Make this card active" on two cards (its limit was three).
    addProject(mockDb, 'a', 'active', LATER);
    addProject(mockDb, 'b', 'active', '2026-12-21T09:00:00.000Z');
    mockDb.migrate(MIGRATIONS.length - 1);
    repo.repeatBurnerMove();
    const fronts = repo.listProjects().filter((p) => p.status === 'active').map((p) => p.id);
    expect(fronts.sort()).toEqual(['a', 'b']);
    expect(status(mockDb, 'untouched')?.status).toBe('parked');
    // Keeping one (the Later › Projects choice) parks the other; the move never undoes it.
    repo.bringForward('a');
    repo.repeatBurnerMove();
    expect(repo.listProjects().filter((p) => p.status === 'active').map((p) => p.id)).toEqual(['a']);
  });
});

describe('the move never undoes a newer change', () => {
  it('a rename or a close made elsewhere before the release is newer than the moved row', () => {
    mockDb = openTestDb();
    addProject(mockDb, 'a', 'active', OLD);
    repo.repeatBurnerMove();
    const moved = status(mockDb, 'a')!.updated_at;
    expect(moved > OLD).toBe(true);
    expect(moved < '2026-12-10T09:00:00.000Z').toBe(true);
  });
});

describe('repo: one front burner', () => {
  beforeEach(() => {
    mockDb = openTestDb();
    addProject(mockDb, 'reno', 'active', LATER, 'Renovation');
    addProject(mockDb, 'web', 'parked', LATER, 'Website relaunch');
    addProject(mockDb, 'tax', 'parked', LATER, 'Tax archive');
    addStep(mockDb, 'r1', 'reno', 0, 1);
    addStep(mockDb, 'r2', 'reno', 1);
    addStep(mockDb, 'r3', 'reno', 2);
    addStep(mockDb, 'w1', 'web', 0);
  });

  const fronts = () => repo.listProjects().filter((p) => p.status === 'active').map((p) => p.id);

  it('swap: the new one comes forward, the old one goes back with its to-dos kept', () => {
    const before = repo.bringForward('web');
    expect(fronts()).toEqual(['web']);
    expect(repo.projectSteps('reno')).toHaveLength(3);
    expect(repo.projectSteps('web')).toHaveLength(1);
    repo.restoreStatuses(before);
    expect(fronts()).toEqual(['reno']);
  });

  it('two in front (older build): keeping one parks the other', () => {
    mockDb.runSync("UPDATE project SET status = 'active' WHERE id = 'tax'");
    expect(fronts().sort()).toEqual(['reno', 'tax']);
    repo.bringForward('tax');
    expect(fronts()).toEqual(['tax']);
  });

  it('park it: back burner, to-dos kept; Undo brings it back', () => {
    const snap = repo.parkProject('reno');
    expect(fronts()).toEqual([]);
    expect(repo.projectSteps('reno')).toHaveLength(3);
    repo.restoreStatuses(snap);
    expect(fronts()).toEqual(['reno']);
  });

  it('a new title goes on the back burner, without a date or to-dos', () => {
    const id = repo.addBackBurner('  Garden shed ');
    const p = repo.getProject(id as string);
    expect(p).toMatchObject({ name: 'Garden shed', status: 'parked', by_when: null, stepCount: 0 });
    expect(repo.addBackBurner('   ')).toBeNull();
    expect(fronts()).toEqual(['reno']);
  });

  it('any open to-do can go on a day, not only the next one', () => {
    const r = repo.planStep('r3', '2026-12-16', '2026-12-15');
    expect(r).not.toBeNull();
    const t = mockDb.getFirstSync<{ date: string; project_step_id: string }>('SELECT date, project_step_id FROM task WHERE id = ?', r!.taskId);
    expect(t).toEqual({ date: '2026-12-16', project_step_id: 'r3' });
    expect(repo.getStep('r3')?.planned_date).toBe('2026-12-16');
    expect(repo.dayProjectMarks('2026-12-16').get(r!.taskId)).toEqual({ projectId: 'reno', name: 'Renovation' });
    expect(repo.projectOnDay('reno', '2026-12-16')).toBe(true);
    expect(repo.projectOnDay('reno', '2026-12-15')).toBe(false);
  });

  it.each(['next', 'someday'])('a to-do waiting in %s comes back to the day as the same task, and undo puts it back', (list) => {
    const first = repo.planStep('r2', '2026-12-15', '2026-12-15')!;
    mockDb.runSync("UPDATE task SET list = ?, date = NULL, came_from_date = '2026-12-15' WHERE id = ?", list, first.taskId);
    const again = repo.planStep('r2', '2026-12-16', '2026-12-16')!;
    expect(again.taskId).toBe(first.taskId);
    const all = () => mockDb.getAllSync('SELECT list, date, came_from_date FROM task WHERE project_step_id = ? AND deleted_at IS NULL', 'r2');
    expect(all()).toEqual([{ list: 'day', date: '2026-12-16', came_from_date: null }]);
    repo.unplanStep(again);
    expect(all()).toEqual([{ list, date: null, came_from_date: '2026-12-15' }]);
  });

  it('a to-do as the highlight: on today once, and it takes over from another highlight', () => {
    const day = '2026-12-15';
    mockDb.runSync(
      "INSERT INTO task (id, created_at, updated_at, text, list, date, position, is_highlight) VALUES ('old', ?, ?, 'Old', 'day', ?, 0, 1)",
      OLD, OLD, day,
    );
    const copies = () => mockDb.getAllSync('SELECT date, is_highlight FROM task WHERE project_step_id = ? AND deleted_at IS NULL', 'r2');
    repo.highlightStep('r2', day, day);
    repo.highlightStep('r2', day, day);
    expect(copies()).toEqual([{ date: day, is_highlight: 1 }]);
    expect(repo.getTask('old')?.is_highlight).toBe(false);
  });

  it('Make it next and Move up / down keep the order in the data', () => {
    repo.makeStepNext('r3');
    expect(repo.projectSteps('reno').map((s) => s.id)).toEqual(['r1', 'r3', 'r2']);
    repo.moveStep('r3', 1);
    expect(repo.projectSteps('reno').map((s) => s.id)).toEqual(['r1', 'r2', 'r3']);
  });

  it('Someday → Project makes a back-burner title from the task', () => {
    mockDb.runSync(
      "INSERT INTO task (id, created_at, updated_at, text, list, position) VALUES ('t1', ?, ?, 'Paint the fence', 'someday', 0)",
      OLD, OLD,
    );
    const r = repo.taskToBackBurner('t1');
    expect(repo.getProject(r!.projectId)).toMatchObject({ name: 'Paint the fence', status: 'parked' });
    expect(repo.getTask('t1')?.deleted_at).toBeTruthy();
  });

  it('the one-time texts: Today once, on the first day; Projects once', () => {
    mockDb.runSync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('burners_moved', '3')");
    expect(repo.burnersMovedCount()).toBe(3);
    expect(repo.movedLineState()).toEqual({ firstShownDay: null, chosen: false });
    repo.markMovedLineShown('2026-12-15');
    repo.markMovedLineShown('2026-12-16');
    expect(repo.movedLineState().firstShownDay).toBe('2026-12-15');
    expect(repo.movedPageShows()).toBe(true);
    repo.markMovedPageSeen();
    expect(repo.movedPageShows()).toBe(false);
    repo.hideNudgeFor('2026-12-15');
    expect(repo.nudgeHiddenOn('2026-12-15')).toBe(true);
    expect(repo.nudgeHiddenOn('2026-12-16')).toBe(false);
  });
});
