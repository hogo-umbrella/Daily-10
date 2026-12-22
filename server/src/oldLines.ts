// One-time clean-up (owner, 22 Dec 2026): lines left behind by habits and a repeating task that
// no longer exist. By default it only says what it would do; it changes something only when
// OLD_LINES_CLEANUP=run is set on the server, after the owner has seen that list.
import type { Db } from './db.js';
import { occursOn, ruleFromRecord, sameText } from './repeatRules.js';
import type { TaskRow } from './rules.js';
import { activeRules } from './store.js';

/** The old line, and the new habit that takes its place. Without that habit nothing is removed. */
export const REPLACED = [
  { old: '7min workout + wegen', habit: '7 min workout + wegen' },
  { old: 'Sport', habit: 'Sporten' },
];
export const DAILY = 'Daily Prep';
/** The first day the new habits are on the card. Days before it are never touched. */
export const FROM = '2026-12-23';
export const DAILY_RULE_ID = 'daily-prep-2026-12-23';
const DONE_KEY = 'old-lines-cleanup-2026-12-22';

export type OldLinesPlan = {
  start: string;
  remove: TaskRow[];
  /** Daily Prep lines that become the lines of the repeating task. */
  link: TaskRow[];
  /** The rule the lines are linked to; `newRule` when it still has to be made. */
  ruleId: string;
  newRule: boolean;
  /** Why something is left alone. */
  notes: string[];
};

const dailyRule = (start: string, iso: string): Record<string, unknown> => ({
  id: DAILY_RULE_ID, created_at: iso, updated_at: iso, text: DAILY, start_date: start, interval: 1, unit: 'day',
  weekdays: '[]', month_mode: null, day_of_month: null, nth: null, weekday: null, month: null,
  ends_type: 'never', end_date: null, count: null, ended_on: null, card_order: null, source: 'owner',
});

export async function planOldLines(db: Db, today: string): Promise<OldLinesPlan> {
  const start = today > FROM ? today : FROM;
  const notes: string[] = [];
  const { rows: habitRows } = await db.query<{ id: string; data: unknown }>(
    `SELECT id, data FROM sync_record WHERE tbl = 'habit' AND deleted_at IS NULL`,
  );
  const habits = habitRows.map((h) => ({
    id: h.id,
    ...((typeof h.data === 'string' ? JSON.parse(h.data) : h.data) as { card_text?: string; status?: string }),
  }));
  const habitIds = new Set(habits.map((h) => h.id));
  const { rows: ruleRows } = await db.query<{ id: string }>(
    `SELECT id FROM sync_record WHERE tbl = 'repeat_rule' AND deleted_at IS NULL`,
  );
  const ruleIds = new Set(ruleRows.map((r) => r.id));

  // Lines from the start day on, and unticked ones midnight has already carried to Next.
  const { rows: tasks } = await db.query<TaskRow>(
    `SELECT * FROM task WHERE deleted_at IS NULL AND source = 'owner' AND project_step_id IS NULL
       AND ((list = 'day' AND date >= $1) OR (list = 'next' AND done = 0 AND came_from_date >= $2))
     ORDER BY date, position, id`,
    [start, FROM],
  );
  // Left behind = its habit or repeating task does not exist (any more), or it never had one.
  const left = tasks.filter(
    (t) => !(t.habit_id && habitIds.has(t.habit_id)) && !(t.repeat_rule_id && ruleIds.has(t.repeat_rule_id)),
  );

  const remove: TaskRow[] = [];
  const drop = (t: TaskRow) => {
    if (t.done) return;
    if (t.is_highlight) notes.push(`kept, it is a highlight: ${t.text} on ${t.date}`);
    else remove.push(t);
  };
  for (const r of REPLACED) {
    const habit = habits.find((h) => h.status === 'active' && sameText(h.card_text ?? '', r.habit));
    if (!habit) notes.push(`"${r.old}" left alone: no running habit "${r.habit}"`);
    else left.filter((t) => sameText(t.text, r.old)).forEach(drop);
  }

  const existing = (await activeRules(db, today)).find((r) => sameText(r.text, DAILY));
  const rule = existing ?? ruleFromRecord(DAILY_RULE_ID, dailyRule(start, ''))!;
  const taken = new Set(
    (
      await db.query<{ day: string }>(`SELECT occurrence_date AS day FROM task WHERE repeat_rule_id = $1`, [rule.id])
    ).rows.map((r) => r.day),
  );
  const link: TaskRow[] = [];
  // A ticked or highlighted line is linked before a plain one on the same day.
  const daily = left.filter((t) => sameText(t.text, DAILY)).sort((a, b) => b.done - a.done || b.is_highlight - a.is_highlight);
  for (const t of daily) {
    if (t.list === 'day' && t.date && !taken.has(t.date) && occursOn(rule, t.date)) {
      taken.add(t.date);
      link.push(t);
    } else drop(t);
  }
  return { start, remove, link, ruleId: rule.id, newRule: !existing, notes };
}

/** The plan as plain lines for the server log: each text with every day it is on. */
export function describeOldLines(p: OldLinesPlan): string[] {
  const group = (rows: TaskRow[]) => {
    const by = new Map<string, string[]>();
    for (const t of rows) by.set(t.text, [...(by.get(t.text) ?? []), t.list === 'next' ? 'Next' : String(t.date)]);
    return [...by].map(([text, days]) => `"${text}" x${days.length}: ${days.sort().join(' ')}`);
  };
  return [
    ...group(p.remove).map((s) => `remove ${s}`),
    ...group(p.link).map((s) => `keep and link ${s}`),
    p.newRule ? `new repeating task "${DAILY}", every day from ${p.start}` : `"${DAILY}" already repeats: that one is used`,
    ...p.notes,
  ];
}

/** Preview, or with `run` the real thing, once. Safe to start again if it was cut off halfway. */
export async function cleanOldLines(db: Db, today: string, run: boolean, now = new Date()): Promise<string[]> {
  const { rows: done } = await db.query('SELECT key FROM server_secret WHERE key = $1', [DONE_KEY]);
  if (done.length) return [];
  const plan = await planOldLines(db, today);
  const text = describeOldLines(plan);
  if (!run) return ['PREVIEW, nothing changed', ...text];
  const iso = now.toISOString();
  if (plan.newRule) {
    await db.query(
      `INSERT INTO sync_record (tbl, id, updated_at, data, deleted_at, rev)
       VALUES ('repeat_rule', $1, $2, $3, NULL, nextval('task_rev')) ON CONFLICT (tbl, id) DO NOTHING`,
      [plan.ruleId, iso, JSON.stringify(dailyRule(plan.start, iso))],
    );
  }
  await db.query(
    `UPDATE task SET repeat_rule_id = $2, occurrence_date = date, habit_id = NULL, updated_at = $3, rev = nextval('task_rev')
     WHERE id = ANY($1::text[])`,
    [plan.link.map((t) => t.id), plan.ruleId, iso],
  );
  await db.query(
    `UPDATE task SET deleted_at = $2, updated_at = $2, rev = nextval('task_rev')
     WHERE id = ANY($1::text[]) AND deleted_at IS NULL AND done = 0`,
    [plan.remove.map((t) => t.id), iso],
  );
  await db.query(`INSERT INTO server_secret (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`, [DONE_KEY, iso]);
  return ['DONE', ...text];
}
