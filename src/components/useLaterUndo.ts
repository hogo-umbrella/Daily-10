import { useCallback, useState } from 'react';
import { notifyChanged, repo, useDataVersion } from '@/data';
import { moveMessage, type MoveTarget } from '@/lib/tasks';

export type Undo = { key: number; message: string; restore: () => void };

let undoSeq = 0;
const nextUndoKey = () => ++undoSeq;

/** An Undo started on a screen that closes right away (a closed project): the Later list shows it. */
let handedOff: Undo | null = null;

/** Show this Undo on the Later list once the current screen has closed. */
export function handOffUndo(message: string, restore: () => void) {
  handedOff = { key: nextUndoKey(), message, restore };
  notifyChanged();
}

function takeHandedOff(): Undo | null {
  const u = handedOff;
  handedOff = null;
  return u;
}

/**
 * Undo for the Later screens: every action that acts at once keeps what was there before
 * and shows the Undo bar for 5 seconds.
 */
export function useLaterUndo(today: string, takesHandOff = false) {
  const [undo, setUndo] = useState<Undo | null>(null);
  // A handed-off Undo is taken when the data changes (React's "adjust state while rendering").
  const version = useDataVersion();
  const [seen, setSeen] = useState(version);
  if (seen !== version) {
    setSeen(version);
    const taken = takesHandOff ? takeHandedOff() : null;
    if (taken) setUndo(taken);
  }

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

  /** Someday → Project: the task becomes a title on the back burner. */
  const toBackBurner = (id: string) => {
    const r = repo.taskToBackBurner(id);
    if (!r) return;
    show(`${r.before.text} is on the back burner`, () => {
      repo.deleteProject(r.projectId);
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

  return { undo, show, move, remove, done, toBackBurner, onUndo, clear };
}
