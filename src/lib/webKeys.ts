// Keys on the website (design canvas, page "Mouse and keyboard", approved 12 Dec 2026).
// Every key does something the iPhone app already does. Keys only work outside text fields.

export type KeyAction =
  // Days
  | 'prevDay'
  | 'nextDay'
  | 'today'
  // Going places
  | 'tabToday'
  | 'tabLater'
  | 'tabProgress'
  | 'menu'
  | 'help'
  // A task line
  | 'up'
  | 'down'
  | 'toggle'
  | 'open'
  | 'moveUp'
  | 'moveDown'
  | 'remove'
  // Adding, undo
  | 'add'
  // Later › Projects: open or fold the back burner
  | 'backBurner'
  | 'undo'
  | 'clearFocus';

export type KeyInput = {
  key: string;
  altKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
};

/** Which action a key press means, or null. ⌘Z (Ctrl+Z on Windows) is the only key with ⌘/Ctrl. */
export function keyAction(e: KeyInput): KeyAction | null {
  const k = e.key;
  if (e.metaKey || e.ctrlKey) {
    return (k === 'z' || k === 'Z') && !e.shiftKey && !e.altKey ? 'undo' : null;
  }
  if (e.altKey) {
    if (k === 'ArrowUp') return 'moveUp';
    if (k === 'ArrowDown') return 'moveDown';
    return null;
  }
  switch (k) {
    case 'ArrowLeft':
      return 'prevDay';
    case 'ArrowRight':
      return 'nextDay';
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case ' ':
    case 'Spacebar':
      return 'toggle';
    case 'Enter':
      return 'open';
    case 'Backspace':
    case 'Delete':
      return 'remove';
    case 'Escape':
      return 'clearFocus';
    case '?':
      return 'help';
    case '1':
      return 'tabToday';
    case '2':
      return 'tabLater';
    case '3':
      return 'tabProgress';
  }
  switch (k.toLowerCase()) {
    case 't':
      return 'today';
    case 'm':
      return 'menu';
    case 'n':
      return 'add';
    case 'b':
      return 'backBurner';
  }
  return null;
}

/**
 * The line the keyboard points at after ↑ or ↓. With nothing pointed at yet, ↓ starts at the
 * first line and ↑ at the last. Stays inside the card (no wrapping round).
 */
export function stepFocus(ids: string[], current: string | null, dir: 1 | -1): string | null {
  if (ids.length === 0) return null;
  const i = current ? ids.indexOf(current) : -1;
  if (i < 0) return dir > 0 ? ids[0] : ids[ids.length - 1];
  return ids[Math.max(0, Math.min(ids.length - 1, i + dir))];
}

/**
 * After the pointed-at line went away (deleted, moved to another day): point at the line that
 * took its place, or the one above when it was the last. Null when the card is empty.
 */
export function keepFocus(before: string[], after: string[], current: string | null): string | null {
  if (!current) return null;
  if (after.includes(current)) return current;
  const i = before.indexOf(current);
  if (i < 0 || after.length === 0) return null;
  return after[Math.min(i, after.length - 1)];
}
