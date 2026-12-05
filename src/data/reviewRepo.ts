// Reads and writes for the weekly review: the bar on Today (review_bar), the habit review
// rows, the tasks not done, and the finished review (weekly_review). The rules are pure and
// tested in src/lib/review.ts; this file only applies them.
import { addDays } from '@/lib/dates';
import {
  BAR_HOURS,
  habitReview,
  reviewBar,
  reviewMoment,
  tasksForReview,
  weekScore,
  type BarRow,
  type HabitReviewRow,
  type ReviewBarState,
  type ReviewHabit,
} from '@/lib/review';
import type { ReviewSetting } from '@/lib/reminders';
import type { Task } from '@/lib/types';
import { getDb, newId, nowIso } from './db';
import { getTask, listTasks } from './repo';

function settings(): ReviewSetting {
  const r = getDb().getFirstSync<{ remind_me: number; weekday: number; time: string }>(
    'SELECT remind_me, weekday, time FROM review_settings',
  );
  return { remind_me: !!r?.remind_me, weekday: r?.weekday ?? 7, time: r?.time ?? '10:00' };
}

function reviewedSet(): Set<string> {
  return new Set(
    getDb()
      .getAllSync<{ week_start: string }>('SELECT week_start FROM weekly_review WHERE completed_at IS NOT NULL')
      .map((r) => r.week_start),
  );
}

// ---------- the bar on Today ----------

/**
 * The bar to show now, or null. The first time a week's bar shows, its review_bar row is
 * written (shown_at). A bar whose two days have passed gets dismissed_at (auto-removed).
 */
export function currentBar(now: Date = new Date()): ReviewBarState | null {
  const d = getDb();
  const s = settings();
  const bars = d.getAllSync<BarRow>('SELECT week_start, shown_at, dismissed_at FROM review_bar');
  // Auto-remove: two days after it appeared.
  for (const b of bars) {
    if (b.shown_at && !b.dismissed_at) {
      const removeAt = new Date(reviewMoment(b.week_start, s).getTime() + BAR_HOURS * 3_600_000);
      if (removeAt <= now) {
        b.dismissed_at = removeAt.toISOString();
        d.runSync('UPDATE review_bar SET dismissed_at = ?, updated_at = ? WHERE week_start = ?', b.dismissed_at, nowIso(), b.week_start);
      }
    }
  }
  const bar = reviewBar(now, s, { bars, reviewed: reviewedSet() });
  if (bar && !bars.some((b) => b.week_start === bar.weekStart)) {
    const ts = nowIso();
    d.runSync(
      'INSERT INTO review_bar (id, created_at, updated_at, week_start, shown_at, dismissed_at) VALUES (?, ?, ?, ?, ?, NULL)',
      newId(), ts, ts, bar.weekStart, now.toISOString(),
    );
  }
  return bar;
}

/** Swiped away (either direction): gone for that week. */
export function dismissBar(monday: string) {
  const d = getDb();
  const ts = nowIso();
  const has = d.getFirstSync('SELECT id FROM review_bar WHERE week_start = ?', monday);
  if (has) d.runSync('UPDATE review_bar SET dismissed_at = ?, updated_at = ? WHERE week_start = ?', ts, ts, monday);
  else {
    d.runSync(
      'INSERT INTO review_bar (id, created_at, updated_at, week_start, shown_at, dismissed_at) VALUES (?, ?, ?, ?, ?, ?)',
      newId(), ts, ts, monday, ts, ts,
    );
  }
}

// ---------- habit review ----------

/** Habit review rows for a week (habits in their set order; only habits with a line that week). */
export function habitRows(monday: string, today: string): HabitReviewRow[] {
  const d = getDb();
  const habits = d.getAllSync<ReviewHabit>(
    'SELECT id, card_text AS name, rhythm_type, times_per_week FROM habit ORDER BY position, created_at',
  );
  const lines = d
    .getAllSync<{ habit_id: string; date: string; done: number; skipped: number }>(
      `SELECT habit_id, date, done, skipped FROM task
       WHERE habit_id IS NOT NULL AND list = 'day' AND deleted_at IS NULL AND date >= ? AND date <= ?`,
      monday, addDays(monday, 6),
    )
    .map((l) => ({ ...l, done: !!l.done, skipped: !!l.skipped }));
  return habitReview(habits, lines, monday, today);
}

/** The week's habit lines done ÷ planned, and its colour. */
export function weekSummary(monday: string, today: string) {
  return weekScore(habitRows(monday, today));
}

// ---------- tasks not done ----------

/** Open tasks on Next from that week, oldest first (docs/05 item 10). */
export function reviewTasks(monday: string): Task[] {
  return tasksForReview(listTasks('next'), monday);
}

export function taskSnapshot(id: string): Task | null {
  return getTask(id);
}

// ---------- finished ----------

export function reviewOf(monday: string): { completed_at: string | null; week_score: number | null } | null {
  return getDb().getFirstSync<{ completed_at: string | null; week_score: number | null }>(
    'SELECT completed_at, week_score FROM weekly_review WHERE week_start = ?',
    monday,
  );
}

/** Week reviewed: store completed_at and the week's score. */
export function completeReview(monday: string, today: string) {
  const d = getDb();
  const ts = nowIso();
  const { score } = weekSummary(monday, today);
  const has = d.getFirstSync('SELECT id FROM weekly_review WHERE week_start = ?', monday);
  if (has) {
    d.runSync('UPDATE weekly_review SET completed_at = ?, week_score = ?, updated_at = ? WHERE week_start = ?', ts, score, ts, monday);
  } else {
    d.runSync(
      'INSERT INTO weekly_review (id, created_at, updated_at, week_start, completed_at, week_score) VALUES (?, ?, ?, ?, ?, ?)',
      newId(), ts, ts, monday, ts, score,
    );
  }
}
