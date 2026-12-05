// Tapping the Today tab always returns to today's card (owner change, 5 Dec 2026),
// also when Today is already the active tab. The tab bar sends this signal; Today listens.
const listeners = new Set<() => void>();

export function pressTodayTab() {
  listeners.forEach((l) => l());
}

/** Listen for a tap on the Today tab. Returns a function that stops listening. */
export function onTodayTabPress(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
