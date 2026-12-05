import { useCallback, useState } from 'react';
import { notifyChanged, repo } from '@/data';
import { moveMessage, type MoveTarget } from '@/lib/tasks';

export type Undo = { key: number; message: string; restore: () => void };

let undoSeq = 0;
const nextUndoKey = () => ++undoSeq;

/**
 * Undo for the Later screens: every action that acts at once keeps what was there before
 * and shows the Undo bar for 5 seconds.
 */
export function useLaterUndo(today: string) {
  const [undo, setUndo] = useState<Undo | null>(null);

  const show = useCallback((message: string, restore: () => void) => {
    notifyChanged();
    setUndo({ key: nextUndoKey(), message, restore });
  }, []);

  const move = (id: string, target: MoveTarget) => {
    const t = repo.getTask(id);
    if (!t) return;
    const r = repo.moveTask(id, target, today);
    if (!r) return;
    show(moveMessage(t.text, target, r.landedOn), () => repo.restoreTaskSnapshot(r.before));
  };

  const remove = (id: string) => {
    const before = repo.getTask(id);
    if (!before) return;
    repo.deleteTask(id);
    show(`${before.text} deleted`, () => repo.restoreTaskSnapshot(before));
  };

  const done = (id: string) => {
    const before = repo.getTask(id);
    if (!before) return;
    repo.setDone(id, true);
    show(`${before.text} is done`, () => repo.restoreTaskSnapshot(before));
  };

  const toProject = (id: string, projectId: string, projectName: string) => {
    const r = repo.taskToProject(id, projectId);
    if (!r) return;
    show(`${r.before.text} is a step of ${projectName}`, () => {
      repo.deleteStep(r.stepId);
      repo.restoreTaskSnapshot(r.before);
    });
  };

  const onUndo = () => {
    if (!undo) return;
    undo.restore();
    notifyChanged();
    setUndo(null);
  };
  const clear = useCallback(() => setUndo(null), []);

  return { undo, show, move, remove, done, toProject, onUndo, clear };
}
