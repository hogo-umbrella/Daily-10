// Data reads and small notes for Okido on Today (phase 2). Notes live in app_meta, so no new
// tables or columns are needed. The rules themselves are in src/lib/okidoToday.ts.
import { addDays, daysBetween, todayKey } from '@/lib/dates';
import { previousOpenDay } from '@/lib/okidoToday';
import type { Task } from '@/lib/types';
import { getDb, nowIso } from './db';
import { getMeta, getTask, setMeta } from './repo';

const K_OPEN_AT = 'okido_open_at';
const K_PREV_OPEN_AT = 'okido_prev_open_at';
const K_OPEN_DAY = 'okido_open_day';
const K_PREV_OPEN_DAY = 'okido_prev_open_day';
const K_CLAUDE_SEEN_AT = 'okido_claude_seen_at';
const K_NEXT_SEEN_DAY = 'okido_next_seen_day';
const HL_PREFIX = 'okido_highlight:';

function deleteMeta(key: string) {
  getDb().runSync('DELETE FROM app_meta WHERE key = ?', key);
}

/**
 * The app was opened or came back to the foreground. Keeps the open before this one
 * (time and day) for items 2 and 4. The first time, the previous open day is worked out
 * from opened_day.
 */
export function recordAppOpen(now: string = nowIso(), today: string = todayKey()) {
  const at = getMeta(K_OPEN_AT);
  if (at) setMeta(K_PREV_OPEN_AT, at);
  setMeta(K_OPEN_AT, now);

  const day = getMeta(K_OPEN_DAY);
  if (!day) {
    const rows = getDb().getAllSync<{ date: string; opened_at: string }>('SELECT date, opened_at FROM opened_day');
    const prev = previousOpenDay(rows, today, (iso) => todayKey(new Date(iso)));
    if (prev) setMeta(K_PREV_OPEN_DAY, prev);
  } else if (day !== today) {
    setMeta(K_PREV_OPEN_DAY, day);
  }
  setMeta(K_OPEN_DAY, today);
}

/** Item 4: whole days since the open before today (null when unknown). */
export function daysSincePreviousOpen(today: string): number | null {
  const prev = getMeta(K_PREV_OPEN_DAY);
  if (!prev || prev >= today) return null;
  return daysBetween(prev, today);
}

/** Item 5: days since the first day the app was used (repo.firstDay). */
export function daysSinceInstall(today: string): number | null {
  const first = getMeta('first_day');
  return first ? daysBetween(first, today) : null;
}

// ---------- item 2: tasks Claude added ----------

function claudeSince(): string | null {
  const prev = getMeta(K_PREV_OPEN_AT);
  const seen = getMeta(K_CLAUDE_SEEN_AT);
  if (!prev) return seen;
  return seen && seen > prev ? seen : prev;
}

/** Open tasks Claude added since the app was last opened (and since "Show" was last used). */
export function claudeAddedSinceOpen(): { list: string; date: string | null }[] {
  const since = claudeSince();
  if (!since) return [];
  return getDb().getAllSync<{ list: string; date: string | null }>(
    `SELECT list, date FROM task WHERE source = 'claude' AND done = 0 AND deleted_at IS NULL AND created_at > ?`,
    since,
  );
}

export function markClaudeShown(now: string = nowIso()) {
  setMeta(K_CLAUDE_SEEN_AT, now);
}

// ---------- item 4: tasks waiting in Next ----------

export function nextCount(): number {
  return (
    getDb().getFirstSync<{ n: number }>(`SELECT COUNT(*) AS n FROM task WHERE list = 'next' AND done = 0 AND deleted_at IS NULL`)?.n ?? 0
  );
}

export function nextSeenOn(today: string): boolean {
  return getMeta(K_NEXT_SEEN_DAY) === today;
}

export function markNextSeen(today: string) {
  setMeta(K_NEXT_SEEN_DAY, today);
}

// ---------- item 17: yesterday's highlight ----------

/**
 * Remember today's highlight (a task, not a habit line). At midnight an open highlight moves
 * to Next and loses its switch, so tomorrow needs this note to know which task it was.
 * Notes older than yesterday are removed.
 */
export function rememberHighlight(day: string, taskId: string | null) {
  const key = HL_PREFIX + day;
  if (getMeta(key) !== (taskId ?? null)) {
    if (taskId) setMeta(key, taskId);
    else deleteMeta(key);
  }
  getDb().runSync('DELETE FROM app_meta WHERE key LIKE ? AND key < ?', `${HL_PREFIX}%`, HL_PREFIX + addDays(day, -1));
}

/** Yesterday's highlight when it is still open and not on today's card. */
export function openYesterdayHighlight(today: string): Task | null {
  const id = getMeta(HL_PREFIX + addDays(today, -1));
  if (!id) return null;
  const t = getTask(id);
  if (!t || t.deleted_at || t.done || t.habit_id) return null;
  if (t.list === 'day' && t.date === today) return null;
  return t;
}
