// Website: the day on screen is in the address (okidooo.be/today?day=2026-12-14), so a day can be
// bookmarked or reloaded. Today itself is plain /today.

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day asked for in an address's search part, or null (missing or not a real date). */
export function dayFromSearch(search: string): string | null {
  const day = new URLSearchParams(search).get('day');
  if (!day || !DAY.test(day)) return null;
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? day : null;
}

/** The address for a day on Today. */
export function dayPath(day: string, today: string): string {
  return day === today ? '/today' : `/today?day=${day}`;
}
