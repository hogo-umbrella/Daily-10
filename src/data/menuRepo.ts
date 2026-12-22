// Reads and writes for the Menu screens and onboarding: resolutions and habits,
// repeating tasks, birthdays, reminders, weekly review settings, export and delete.
// The rules live in src/lib (resolutions.ts, reminders.ts, repeat.ts); this file applies them.
import { addDays } from '@/lib/dates';
import { isVisibleOn, rollForward, sortForDay, type GoodToKnow } from '@/lib/goodToKnow';
import type { HabitReviewRow } from '@/lib/review';
import { ruleIsActive } from '@/lib/menu';
import {
  DEFAULT_REMINDERS,
  DEFAULT_REVIEW,
  normaliseTime,
  pastWeekStarts,
  sortBirthdays,
  type ReminderKind,
  type ReminderSetting,
  type ReviewSetting,
} from '@/lib/reminders';
import { planRuleChange, ruleFromMenu, shortRhythm, stopAfter, type RepeatPattern, type RepeatRule } from '@/lib/repeat';
import {
  draftFromHabit,
  habitChange,
  normaliseDraft,
  type HabitDraft,
  type ResolutionStatus,
} from '@/lib/resolutions';
import type { Habit } from '@/lib/types';
import { getDb, newId, nowIso } from './db';
import { allRules, ensureDay, firstDay, getMeta, getRule, setMeta } from './repo';
import { habitRows, weekSummary } from './reviewRepo';

// ---------- resolutions and habits ----------

type HabitRow = Omit<Habit, 'weekdays' | 'choices' | 'needs_choice'> & {
  weekdays: string;
  choices: string;
  needs_choice: number;
};
const toHabit = (r: HabitRow): Habit => ({
  ...r,
  weekdays: JSON.parse(r.weekdays || '[]'),
  choices: JSON.parse(r.choices || '[]'),
  needs_choice: !!r.needs_choice,
});

export type Resolution = {
  id: string;
  name: string;
  year: number;
  position: number;
  status: ResolutionStatus;
  paused_at: string | null;
  set_aside_at: string | null;
};

export type ResolutionWithHabits = Resolution & { habits: Habit[] };

export function listResolutions(): ResolutionWithHabits[] {
  const d = getDb();
  const res = d.getAllSync<Resolution>('SELECT * FROM resolution ORDER BY position, created_at');
  const habits = d.getAllSync<HabitRow>('SELECT * FROM habit ORDER BY position, created_at').map(toHabit);
  return res.map((r) => ({ ...r, habits: habits.filter((h) => h.resolution_id === r.id) }));
}

export function getResolution(id: string): ResolutionWithHabits | null {
  return listResolutions().find((r) => r.id === id) ?? null;
}

/** "4 resolutions" counts every resolution not set aside for this year. */
export function countShownResolutions(): number {
  return getDb().getFirstSync<{ n: number }>(`SELECT COUNT(*) AS n FROM resolution WHERE status <> 'not_this_year'`)?.n ?? 0;
}

export function addResolution(name: string, today: string): string {
  const d = getDb();
  const id = newId();
  const now = nowIso();
  const pos = d.getFirstSync<{ m: number | null }>('SELECT MAX(position) AS m FROM resolution')?.m ?? -1;
  d.runSync(
    `INSERT INTO resolution (id, created_at, updated_at, name, year, position, status) VALUES (?, ?, ?, ?, ?, ?, 'active')`,
    id, now, now, name.trim(), Number(today.slice(0, 4)), pos + 1,
  );
  return id;
}

export function renameResolution(id: string, name: string) {
  const v = name.trim();
  if (!v) return;
  getDb().runSync('UPDATE resolution SET name = ?, updated_at = ? WHERE id = ?', v, nowIso(), id);
}

/**
 * Today's and later cards that were already opened follow the habits again: due habits get
 * their line, untouched lines of habits no longer due leave (ensureDay does both).
 */
function refreshCards(today: string) {
  const opened = getDb().getAllSync<{ date: string }>('SELECT date FROM opened_day WHERE date >= ? ORDER BY date', today);
  for (const o of opened) ensureDay(o.date, today);
  if (!opened.some((o) => o.date === today)) ensureDay(today, today);
}

/** Pause / Resume, Not this year / Bring back. Nothing is deleted. */
export function setResolutionStatus(id: string, status: ResolutionStatus, today: string) {
  const now = nowIso();
  getDb().runSync(
    `UPDATE resolution SET status = ?, paused_at = ?, set_aside_at = ?, updated_at = ? WHERE id = ?`,
    status,
    status === 'paused' ? now : null,
    status === 'not_this_year' ? now : null,
    now,
    id,
  );
  refreshCards(today);
}

/** Delete…: the resolution, its habits and their history (habit lines) go. */
export function deleteResolution(id: string, today: string) {
  const d = getDb();
  d.withTransactionSync(() => {
    // Habit lines go with their habit (ON DELETE CASCADE), so the weeks ticked go too.
    d.runSync('DELETE FROM habit WHERE resolution_id = ?', id);
    d.runSync('DELETE FROM resolution WHERE id = ?', id);
  });
  refreshCards(today);
}

export function getHabit(id: string): (Habit & { resolutionName: string }) | null {
  const r = getDb().getFirstSync<HabitRow & { r_name: string }>(
    'SELECT h.*, r.name AS r_name FROM habit h JOIN resolution r ON r.id = h.resolution_id WHERE h.id = ?',
    id,
  );
  return r ? { ...toHabit(r), resolutionName: r.r_name } : null;
}

function writeHabitChange(habitId: string, before: object | null, after: object | null) {
  const now = nowIso();
  getDb().runSync(
    'INSERT INTO habit_change (id, created_at, updated_at, habit_id, changed_at, before, after) VALUES (?, ?, ?, ?, ?, ?, ?)',
    newId(), now, now, habitId, now, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null,
  );
}

/**
 * A new habit under a resolution. It is on the card from tomorrow (App-Resolution-Add:
 * "Done. From tomorrow it is on your card."). It goes after the resolution's other habits.
 */
export function addHabit(resolutionId: string, draft: HabitDraft, today: string): string {
  const n = normaliseDraft(draft);
  const d = getDb();
  const id = newId();
  const now = nowIso();
  d.withTransactionSync(() => {
    // Global habit order: after the last habit of this resolution (or at the end).
    const last = d.getFirstSync<{ m: number | null }>('SELECT MAX(position) AS m FROM habit WHERE resolution_id = ?', resolutionId)?.m;
    const max = d.getFirstSync<{ m: number | null }>('SELECT MAX(position) AS m FROM habit')?.m ?? -1;
    const pos = last == null ? max + 1 : last + 1;
    d.runSync('UPDATE habit SET position = position + 1 WHERE position >= ?', pos);
    d.runSync(
      `INSERT INTO habit (id, created_at, updated_at, resolution_id, card_text, rhythm_type, times_per_week,
        weekdays, needs_choice, choices, status, valid_from, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      id, now, now, resolutionId, n.card_text, n.rhythm_type,
      n.rhythm_type === 'times_per_week' ? n.times_per_week : null,
      JSON.stringify(n.weekdays), n.needs_choice ? 1 : 0, JSON.stringify(n.choices), addDays(today, 1), pos,
    );
    writeHabitChange(id, null, n);
  });
  refreshCards(today);
  return id;
}

/** Save on the habit screen. A habit_change row keeps the before and after. Applies from today. */
export function updateHabit(id: string, draft: HabitDraft, today: string) {
  const h = getHabit(id);
  if (!h) return;
  const change = habitChange(draftFromHabit(h), draft);
  if (!change) return;
  const n = change.after;
  const d = getDb();
  d.withTransactionSync(() => {
    d.runSync(
      `UPDATE habit SET card_text = ?, rhythm_type = ?, times_per_week = ?, weekdays = ?, needs_choice = ?, choices = ?,
        updated_at = ? WHERE id = ?`,
      n.card_text, n.rhythm_type, n.rhythm_type === 'times_per_week' ? n.times_per_week : null,
      JSON.stringify(n.weekdays), n.needs_choice ? 1 : 0, JSON.stringify(n.choices), nowIso(), id,
    );
    // The new name shows on today's and later lines; earlier days keep what they had.
    d.runSync(`UPDATE task SET text = ?, updated_at = ? WHERE habit_id = ? AND list = 'day' AND date >= ?`, n.card_text, nowIso(), id, today);
    writeHabitChange(id, change.before, change.after);
  });
  refreshCards(today);
}

/** Pause this habit / Resume this habit. */
export function setHabitStatus(id: string, status: 'active' | 'paused', today: string) {
  const h = getHabit(id);
  if (!h || h.status === status) return;
  getDb().runSync('UPDATE habit SET status = ?, updated_at = ? WHERE id = ?', status, nowIso(), id);
  writeHabitChange(id, { status: h.status }, { status });
  refreshCards(today);
}

/** Delete… on the habit screen: the habit and its lines (history) go. */
export function deleteHabit(id: string, today: string) {
  getDb().runSync('DELETE FROM habit WHERE id = ?', id);
  refreshCards(today);
}

// ---------- repeating tasks ----------

export type RepeatingItem = { id: string; text: string; rhythm: string; rule: RepeatRule & { id: string } };

/** Repeating tasks still running, in the order they were made. */
export function listRepeating(today: string): RepeatingItem[] {
  return allRules()
    .filter((r) => ruleIsActive(r, today))
    .map((r) => ({ id: r.id, text: r.text, rhythm: shortRhythm(r), rule: r }));
}

function ruleFields(r: RepeatRule) {
  return [
    r.text, r.start_date, r.interval, r.unit, JSON.stringify(r.weekdays ?? []), r.month_mode, r.day_of_month, r.nth,
    r.weekday, r.month, r.ends_type, r.end_date, r.count, r.ended_on,
  ];
}
const RULE_SET =
  'text = ?, start_date = ?, interval = ?, unit = ?, weekdays = ?, month_mode = ?, day_of_month = ?, nth = ?, weekday = ?, month = ?, ends_type = ?, end_date = ?, count = ?, ended_on = ?';

/** Untouched copies made ahead (today and later) of a rule: they follow the rule again. */
function dropUntouchedCopies(ruleId: string, fromDay: string) {
  getDb().runSync(
    `DELETE FROM task WHERE repeat_rule_id = ? AND list = 'day' AND date >= ? AND done = 0 AND is_highlight = 0`,
    ruleId, fromDay,
  );
}

/**
 * A new rhythm from Menu → Repeating tasks. It applies from today on (earlier days keep what
 * they had), like a changed Repeat in the task sheet. Null = stop repeating.
 */
export function changeRuleRhythm(ruleId: string, pattern: RepeatPattern | null, today: string) {
  const old = getRule(ruleId);
  if (!old) return;
  if (!pattern) {
    stopRule(ruleId, today);
    return;
  }
  const plan = planRuleChange(old, today, pattern, old.text);
  const d = getDb();
  d.withTransactionSync(() => {
    if (plan.kind === 'update') {
      d.runSync(`UPDATE repeat_rule SET ${RULE_SET}, updated_at = ? WHERE id = ?`, ...ruleFields(plan.rule), nowIso(), ruleId);
      dropUntouchedCopies(ruleId, today);
    } else if (plan.kind === 'split') {
      d.runSync('UPDATE repeat_rule SET ended_on = ?, updated_at = ? WHERE id = ?', plan.ended_on, nowIso(), ruleId);
      // Today's untouched copy goes; the new rule makes its own when the day is opened.
      dropUntouchedCopies(ruleId, today);
      const id = newId();
      const now = nowIso();
      d.runSync(
        `INSERT INTO repeat_rule (id, created_at, updated_at, text, start_date, interval, unit, weekdays, month_mode,
          day_of_month, nth, weekday, month, ends_type, end_date, count, ended_on)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, now, now, ...ruleFields(plan.rule),
      );
    }
  });
  refreshCards(today);
}

/**
 * A new name from Menu → Repeating tasks. The rule and its open lines (today, later, Next,
 * Someday) take it; earlier days and lines already done keep the name they had. The rule itself
 * stays the same one, so its days, its place on the card and "from Claude" do not change.
 */
export function renameRule(ruleId: string, name: string, today: string) {
  const v = name.replace(/\s+/g, ' ').trim();
  const rule = getRule(ruleId);
  if (!rule || !v || v === rule.text) return;
  const d = getDb();
  d.withTransactionSync(() => {
    const now = nowIso();
    d.runSync('UPDATE repeat_rule SET text = ?, updated_at = ? WHERE id = ?', v, now, ruleId);
    d.runSync(
      `UPDATE task SET text = ?, updated_at = ?
       WHERE repeat_rule_id = ? AND done = 0 AND deleted_at IS NULL AND (list != 'day' OR date >= ?)`,
      v, now, ruleId, today,
    );
  });
}

/**
 * "Add a repeating task" in Menu → Repeating tasks: a new rule from today. Today's copy lands
 * on today's card when today matches the rule. Returns the rule's id, or null when nothing was made.
 */
export function addRepeatingTask(text: string, pattern: RepeatPattern | null, today: string): string | null {
  const rule = ruleFromMenu(text, pattern, today);
  if (!rule) return null;
  const id = newId();
  const now = nowIso();
  getDb().runSync(
    `INSERT INTO repeat_rule (id, created_at, updated_at, text, start_date, interval, unit, weekdays, month_mode,
      day_of_month, nth, weekday, month, ends_type, end_date, count, ended_on)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, now, now, ...ruleFields(rule),
  );
  refreshCards(today);
  return id;
}

export type StoppedRule = { rule: RepeatRule & { id: string }; removed: string[] };

/**
 * Swipe left: stop repeating (owner, 12 Dec 2026). The rule ends today: today's copy and the
 * past stay; untouched copies already made for later days go.
 */
export function stopRule(ruleId: string, today: string): StoppedRule | null {
  const rule = getRule(ruleId);
  if (!rule) return null;
  const d = getDb();
  const removed = d
    .getAllSync<{ id: string }>(
      `SELECT id FROM task WHERE repeat_rule_id = ? AND list = 'day' AND date > ? AND done = 0 AND is_highlight = 0 AND deleted_at IS NULL`,
      ruleId, today,
    )
    .map((r) => r.id);
  const now = nowIso();
  d.withTransactionSync(() => {
    d.runSync('UPDATE repeat_rule SET ended_on = ?, updated_at = ? WHERE id = ?', stopAfter(today).ended_on, now, ruleId);
    for (const id of removed) d.runSync('UPDATE task SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
  });
  return { rule: rule as RepeatRule & { id: string }, removed };
}

export function undoStopRule(s: StoppedRule) {
  const d = getDb();
  d.withTransactionSync(() => {
    d.runSync('UPDATE repeat_rule SET ended_on = ?, updated_at = ? WHERE id = ?', s.rule.ended_on, nowIso(), s.rule.id);
    for (const id of s.removed) d.runSync('UPDATE task SET deleted_at = NULL, updated_at = ? WHERE id = ?', nowIso(), id);
  });
}

// ---------- birthdays ----------

/** birthYear: optional, for the age. fromClaude: added by Claude (shown in the list). */
export type Birthday = { id: string; name: string; day: number; month: number; birthYear: number | null; fromClaude: boolean; createdAt: string };

type BirthdayRow = { id: string; name: string; day: number; month: number; birth_year: number | null; source: string; created_at: string };
const toBirthday = (r: BirthdayRow): Birthday => ({
  id: r.id,
  name: r.name,
  day: r.day,
  month: r.month,
  birthYear: r.birth_year ?? null,
  fromClaude: r.source === 'claude',
  createdAt: r.created_at,
});

export function listBirthdays(): Birthday[] {
  return sortBirthdays(getDb().getAllSync<BirthdayRow>('SELECT id, name, day, month, birth_year, source, created_at FROM birthday').map(toBirthday));
}

export function saveBirthday(b: { id?: string; name: string; day: number; month: number; birthYear: number | null }): string {
  const d = getDb();
  const now = nowIso();
  if (b.id) {
    d.runSync(
      'UPDATE birthday SET name = ?, day = ?, month = ?, birth_year = ?, updated_at = ? WHERE id = ?',
      b.name.trim(), b.day, b.month, b.birthYear, now, b.id,
    );
    return b.id;
  }
  const id = newId();
  d.runSync(
    'INSERT INTO birthday (id, created_at, updated_at, name, day, month, birth_year) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, now, now, b.name.trim(), b.day, b.month, b.birthYear,
  );
  return id;
}

export function deleteBirthday(id: string): Birthday | null {
  const r = getDb().getFirstSync<BirthdayRow>('SELECT id, name, day, month, birth_year, source, created_at FROM birthday WHERE id = ?', id);
  getDb().runSync('DELETE FROM birthday WHERE id = ?', id);
  return r ? toBirthday(r) : null;
}

/** Undo a delete: the same birthday back (same id, year and source). */
export function restoreBirthday(b: Birthday) {
  getDb().runSync(
    'INSERT OR REPLACE INTO birthday (id, created_at, updated_at, name, day, month, birth_year, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    b.id, b.createdAt, nowIso(), b.name, b.day, b.month, b.birthYear, b.fromClaude ? 'claude' : 'owner',
  );
}

// ---------- reminders and weekly review settings ----------

/** Make sure the reminder rows and review settings exist (with the defaults from the spec). */
/**
 * Default settings rows carry fixed ids and the oldest possible time, so after a reinstall the
 * owner's own settings from the server (always newer) replace them instead of the other way round.
 */
const DEFAULTS_AT = '1970-01-01T00:00:00.000Z';

export function ensureSettings() {
  const d = getDb();
  for (const r of DEFAULT_REMINDERS) {
    const has = d.getFirstSync('SELECT id FROM reminder WHERE kind = ?', r.kind);
    if (!has) {
      d.runSync('INSERT INTO reminder (id, created_at, updated_at, kind, time, enabled) VALUES (?, ?, ?, ?, ?, ?)', `reminder-${r.kind}`, DEFAULTS_AT, DEFAULTS_AT, r.kind, r.time, r.enabled ? 1 : 0);
    }
  }
  if (!d.getFirstSync('SELECT id FROM review_settings')) {
    d.runSync('INSERT INTO review_settings (id, created_at, updated_at, remind_me, weekday, time) VALUES (?, ?, ?, ?, ?, ?)',
      'review-settings', DEFAULTS_AT, DEFAULTS_AT, DEFAULT_REVIEW.remind_me ? 1 : 0, DEFAULT_REVIEW.weekday, DEFAULT_REVIEW.time);
  }
}

export function getReminders(): ReminderSetting[] {
  ensureSettings();
  const rows = getDb().getAllSync<{ kind: ReminderKind; time: string; enabled: number }>('SELECT kind, time, enabled FROM reminder');
  return (['morning', 'evening'] as const).map((k) => {
    const r = rows.find((x) => x.kind === k)!;
    return { kind: k, time: r.time, enabled: !!r.enabled };
  });
}

export function setReminder(kind: ReminderKind, patch: { time?: string; enabled?: boolean }) {
  ensureSettings();
  const d = getDb();
  if (patch.time !== undefined) {
    const t = normaliseTime(patch.time);
    if (t) d.runSync('UPDATE reminder SET time = ?, updated_at = ? WHERE kind = ?', t, nowIso(), kind);
  }
  if (patch.enabled !== undefined) d.runSync('UPDATE reminder SET enabled = ?, updated_at = ? WHERE kind = ?', patch.enabled ? 1 : 0, nowIso(), kind);
}

export function getReview(): ReviewSetting {
  ensureSettings();
  const r = getDb().getFirstSync<{ remind_me: number; weekday: number; time: string }>('SELECT remind_me, weekday, time FROM review_settings');
  return { remind_me: !!r?.remind_me, weekday: r?.weekday ?? 7, time: r?.time ?? '10:00' };
}

export function setReview(patch: Partial<ReviewSetting>) {
  ensureSettings();
  const cur = getReview();
  const next = { ...cur, ...patch };
  const time = normaliseTime(next.time) ?? cur.time;
  getDb().runSync('UPDATE review_settings SET remind_me = ?, weekday = ?, time = ?, updated_at = ?',
    next.remind_me ? 1 : 0, next.weekday, time, nowIso());
}

/** Onboarding: "Allow these three reminders" (on) or "No reminders…" (all three off). */
export function setAllReminders(on: boolean) {
  setReminder('morning', { enabled: on });
  setReminder('evening', { enabled: on });
  setReview({ remind_me: on });
}

/** Open lines on today's card (for "if it is already done, nothing is sent"). */
export function openLinesOn(date: string): number {
  return getDb().getFirstSync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM task WHERE list = 'day' AND date = ? AND done = 0 AND skipped = 0 AND deleted_at IS NULL`,
    date,
  )?.n ?? 0;
}

export function reviewedWeeks(): Set<string> {
  return new Set(
    getDb().getAllSync<{ week_start: string }>('SELECT week_start FROM weekly_review WHERE completed_at IS NOT NULL').map((r) => r.week_start),
  );
}

// ---------- past weeks (docs/05 item 14) ----------

export type PastWeek = {
  monday: string;
  habitDone: number;
  habitPlanned: number;
  /** Done ÷ planned (the stored week_score once reviewed); null when nothing was planned. */
  score: number | null;
  reviewedAt: string | null;
};

export function pastWeeks(today: string): PastWeek[] {
  const reviews = new Map(
    getDb()
      .getAllSync<{ week_start: string; completed_at: string | null; week_score: number | null }>(
        'SELECT week_start, completed_at, week_score FROM weekly_review',
      )
      .map((r) => [r.week_start, r]),
  );
  return pastWeekStarts(firstDay(today), today).map((monday) => {
    const c = weekSummary(monday, today);
    const r = reviews.get(monday);
    const reviewedAt = r?.completed_at ?? null;
    const score = reviewedAt && r?.week_score != null ? r.week_score : c.score;
    return { monday, habitDone: c.done, habitPlanned: c.planned, score, reviewedAt };
  });
}

export type WeekHabitRow = HabitReviewRow;

/** One past week: per habit its seven days and "6 of 7"; tasks done and moved to Next. */
export function weekDetail(monday: string, today: string): { habits: WeekHabitRow[]; tasksDone: number; tasksToNext: number; reviewedAt: string | null } {
  const d = getDb();
  const sunday = addDays(monday, 6);
  const tasksDone = d.getFirstSync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM task WHERE habit_id IS NULL AND list = 'day' AND done = 1 AND deleted_at IS NULL AND date >= ? AND date <= ?`,
    monday, sunday,
  )?.n ?? 0;
  const tasksToNext = d.getFirstSync<{ n: number }>(
    `SELECT COUNT(*) AS n FROM task WHERE list = 'next' AND deleted_at IS NULL AND came_from_date >= ? AND came_from_date <= ?`,
    monday, sunday,
  )?.n ?? 0;
  const rev = d.getFirstSync<{ completed_at: string | null }>('SELECT completed_at FROM weekly_review WHERE week_start = ?', monday);
  return { habits: habitRows(monday, today), tasksDone, tasksToNext, reviewedAt: rev?.completed_at ?? null };
}

// ---------- good to know (feedback round 1, item 6) ----------

type GoodToKnowRow = {
  id: string;
  text: string;
  from_date: string;
  until_date: string;
  repeats_yearly: number;
  hidden_on: string | null;
  created_at: string;
  source?: string;
};

const toGoodToKnow = (r: GoodToKnowRow): GoodToKnow => ({
  id: r.id,
  text: r.text,
  fromDate: r.from_date,
  untilDate: r.until_date,
  repeatsYearly: !!r.repeats_yearly,
  hiddenOn: r.hidden_on,
  createdAt: r.created_at,
  fromClaude: r.source === 'claude',
});

/** Every note; yearly ones whose range has passed move on to next year first. */
export function listGoodToKnow(today: string): GoodToKnow[] {
  const d = getDb();
  const list = d.getAllSync<GoodToKnowRow>('SELECT * FROM good_to_know').map(toGoodToKnow);
  return list.map((n) => {
    const next = rollForward(n, today);
    if (!next) return n;
    d.runSync('UPDATE good_to_know SET from_date = ?, until_date = ?, hidden_on = NULL, updated_at = ? WHERE id = ?', next.fromDate, next.untilDate, nowIso(), n.id);
    return { ...n, ...next, hiddenOn: null };
  });
}

export function getGoodToKnow(id: string, today: string): GoodToKnow | null {
  return listGoodToKnow(today).find((n) => n.id === id) ?? null;
}

/** The boxes on a day: in range, not hidden that day, soonest last day first. */
export function goodToKnowOn(date: string, today: string): GoodToKnow[] {
  return sortForDay(listGoodToKnow(today).filter((n) => isVisibleOn(n, date)));
}

export function addGoodToKnow(n: { text: string; fromDate: string; untilDate: string; repeatsYearly: boolean }): string {
  const id = newId();
  const now = nowIso();
  getDb().runSync(
    'INSERT INTO good_to_know (id, created_at, updated_at, text, from_date, until_date, repeats_yearly) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, now, now, n.text.trim(), n.fromDate, n.untilDate, n.repeatsYearly ? 1 : 0,
  );
  return id;
}

export function updateGoodToKnow(id: string, patch: Partial<Pick<GoodToKnow, 'text' | 'fromDate' | 'untilDate' | 'repeatsYearly' | 'hiddenOn'>>) {
  const cols: [string, unknown][] = [];
  if (patch.text !== undefined) cols.push(['text', patch.text.trim()]);
  if (patch.fromDate !== undefined) cols.push(['from_date', patch.fromDate]);
  if (patch.untilDate !== undefined) cols.push(['until_date', patch.untilDate]);
  if (patch.repeatsYearly !== undefined) cols.push(['repeats_yearly', patch.repeatsYearly ? 1 : 0]);
  if (patch.hiddenOn !== undefined) cols.push(['hidden_on', patch.hiddenOn]);
  if (!cols.length) return;
  getDb().runSync(
    `UPDATE good_to_know SET ${cols.map(([c]) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...(cols.map(([, v]) => v) as (string | number | null)[]),
    nowIso(),
    id,
  );
}

/** × on Today or "Hide for today". */
export function hideGoodToKnow(id: string, date: string) {
  updateGoodToKnow(id, { hiddenOn: date });
}

export function deleteGoodToKnow(id: string): GoodToKnow | null {
  const r = getDb().getFirstSync<GoodToKnowRow>('SELECT * FROM good_to_know WHERE id = ?', id);
  getDb().runSync('DELETE FROM good_to_know WHERE id = ?', id);
  return r ? toGoodToKnow(r) : null;
}

/** Undo after Delete. */
export function restoreGoodToKnow(n: GoodToKnow) {
  getDb().runSync(
    'INSERT OR REPLACE INTO good_to_know (id, created_at, updated_at, text, from_date, until_date, repeats_yearly, hidden_on, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    n.id, n.createdAt, nowIso(), n.text, n.fromDate, n.untilDate, n.repeatsYearly ? 1 : 0, n.hiddenOn, n.fromClaude ? 'claude' : 'owner',
  );
}

// ---------- account and data ----------

const TABLES = [
  'resolution', 'habit', 'habit_change', 'repeat_rule', 'repeat_exception', 'project', 'project_step', 'task',
  'birthday', 'birthday_dismissal', 'good_to_know', 'reminder', 'review_settings', 'weekly_review', 'review_bar', 'milestone',
] as const;

/** Everything in the database as one JSON text (Export my data…). */
export function exportJson(): string {
  const d = getDb();
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = d.getAllSync(`SELECT * FROM ${t}`);
  return JSON.stringify({ app: 'Okido', exported_at: nowIso(), version: 1, data }, null, 2);
}

/** Delete everything…: every table is emptied; the app starts again at Welcome. */
export function deleteEverything(today: string) {
  const d = getDb();
  d.withTransactionSync(() => {
    for (const t of [...TABLES].reverse()) d.runSync(`DELETE FROM ${t}`);
    d.runSync('DELETE FROM opened_day');
    d.runSync('DELETE FROM app_meta');
    // Development seeds must not come back after a deliberate wipe.
    setMeta('seeded', '1');
    setMeta('seeded_later', '1');
    setMeta('seeded_review', '1');
    setMeta('first_day', today);
    setMeta('last_midnight_day', today);
  });
  ensureSettings();
}

export const notificationsAsked = {
  get: () => getMeta('notifications_asked') === '1',
  set: () => setMeta('notifications_asked', '1'),
};
