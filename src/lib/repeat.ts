// Repeating tasks: the rule maths, the ready choices, the words, and the plans for
// changing or stopping a rule. Pure TypeScript (no package), tested in __tests__/repeat.test.ts.
//
// The fields follow docs/03-data-model.md (repeat_rule) and map one-to-one to iCalendar RRULE
// (FREQ, INTERVAL, BYDAY, BYMONTHDAY, BYSETPOS, UNTIL, COUNT), with one exception on purpose:
// a date a month does not have (the 29th to 31st) falls on that month's last day instead of
// being skipped, and 29 February falls on 28 February in a non-leap year.
import { isDroppedWhenMissed } from './rules';
import type { RepeatUnit } from './types';

export type MonthMode = 'day_of_month' | 'nth_weekday' | 'last_day';
export type EndsType = 'never' | 'on_date' | 'after_count';

/** What a rule says, without its name. */
export type RepeatPattern = {
  /** First possible day (the day the rule was made on). Also the anchor for "every n …". */
  start_date: string;
  interval: number;
  unit: RepeatUnit;
  /** For unit week: ISO weekdays, 1 = Monday … 7 = Sunday. */
  weekdays: number[];
  /** For unit month. */
  month_mode: MonthMode | null;
  /** Month (day_of_month) and year: 1 to 31. */
  day_of_month: number | null;
  /** Month (nth_weekday): 1 to 4, or -1 for the last one. */
  nth: number | null;
  /** Month (nth_weekday): ISO weekday. */
  weekday: number | null;
  /** Year: 1 to 12. */
  month: number | null;
  ends_type: EndsType;
  end_date: string | null;
  count: number | null;
};

export type RepeatRule = RepeatPattern & {
  id?: string;
  text: string;
  /** Set by "Stop repeating" or a change from a day on: the last day the rule still counts. */
  ended_on: string | null;
  /** Who made the rule (migration 10): the owner, or Claude through the connector. */
  source?: 'owner' | 'claude';
};

/** A repeat_rule row as SQLite (or the server's copy of it) holds it: weekdays as JSON text. */
export type RepeatRuleRow = Omit<RepeatRule, 'weekdays' | 'source'> & { id: string; weekdays: string | null; source?: string | null };

/** A stored row as a rule. A row without source (before migration 10) is the owner's. */
export function ruleFromRow(r: RepeatRuleRow): RepeatRule & { id: string } {
  let weekdays: number[] = [];
  try {
    const w = JSON.parse(r.weekdays || '[]');
    if (Array.isArray(w)) weekdays = w.map(Number);
  } catch {
    weekdays = [];
  }
  return { ...r, weekdays, source: r.source === 'claude' ? 'claude' : 'owner' };
}

// ---------- calendar helpers (whole days, no time zones) ----------

const DAY_MS = 86_400_000;
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const NTH_WORDS: Record<number, string> = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', [-1]: 'last' };

function parts(key: string): [number, number, number] {
  const [y, m, d] = key.split('-').map(Number);
  return [y, m, d];
}
function keyOf(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function dayNum(key: string): number {
  const [y, m, d] = parts(key);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}
function fromDayNum(n: number): string {
  const dt = new Date(n * DAY_MS);
  return keyOf(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}
/** ISO weekday (1 = Monday) of a day number; day 0 (1 Jan 1970) was a Thursday. */
function isoOfDayNum(n: number): number {
  return ((((n + 3) % 7) + 7) % 7) + 1;
}
function isoWeekdayOf(key: string): number {
  return isoOfDayNum(dayNum(key));
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** 1 → "1st", 22 → "22nd", 13 → "13th". */
export function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/** Which occurrence of its weekday a day is in its month: 1 to 5. */
function nthOfMonth(key: string): number {
  return Math.ceil(parts(key)[2] / 7);
}
/** Is this the last such weekday of its month? */
function isLastOfMonth(key: string): boolean {
  const [y, m, d] = parts(key);
  return d + 7 > daysInMonth(y, m);
}

/** The day a monthly rule gives in month m of year y (null when there is none). */
function monthDay(p: RepeatPattern, y: number, m: number): number | null {
  const len = daysInMonth(y, m);
  const mode = p.month_mode ?? 'day_of_month';
  if (mode === 'last_day') return len;
  if (mode === 'day_of_month') return Math.min(p.day_of_month ?? 1, len);
  const wd = p.weekday ?? 1;
  const nth = p.nth ?? 1;
  if (nth === -1) {
    const lastWd = isoOfDayNum(dayNum(keyOf(y, m, len)));
    return len - ((lastWd - wd + 7) % 7);
  }
  const firstWd = isoOfDayNum(dayNum(keyOf(y, m, 1)));
  const d = 1 + ((wd - firstWd + 7) % 7) + (nth - 1) * 7;
  return d <= len ? d : null;
}

/** The last day the rule can give anything (end date, Stop repeating), or null. */
function lastPossibleDay(r: RepeatPattern & { ended_on?: string | null }): string | null {
  let last: string | null = null;
  if (r.ends_type === 'on_date' && r.end_date) last = r.end_date;
  if (r.ended_on && (!last || r.ended_on < last)) last = r.ended_on;
  return last;
}

/**
 * Walk the rule's days in order from its start up to `until` (inclusive), honouring every
 * way of ending. `visit` returns true to stop early.
 */
function walk(r: RepeatPattern & { ended_on?: string | null }, until: string, visit: (day: string) => boolean | void) {
  const lastEnd = lastPossibleDay(r);
  const last = lastEnd && lastEnd < until ? lastEnd : until;
  const start = r.start_date;
  if (last < start) return;
  const interval = Math.max(1, Math.floor(r.interval || 1));
  const maxCount = r.ends_type === 'after_count' ? Math.max(0, r.count ?? 0) : Infinity;
  let seen = 0;
  const emit = (day: string): boolean => {
    if (seen >= maxCount) return true;
    seen += 1;
    return visit(day) === true || seen >= maxCount;
  };
  const startN = dayNum(start);
  const lastN = dayNum(last);
  const [sy, sm] = parts(start);

  switch (r.unit) {
    case 'day': {
      for (let n = startN; n <= lastN; n += interval) if (emit(fromDayNum(n))) return;
      return;
    }
    case 'week': {
      const days = (r.weekdays.length ? [...new Set(r.weekdays)] : [isoWeekdayOf(start)]).sort((a, b) => a - b);
      const monday = startN - (isoOfDayNum(startN) - 1);
      for (let w = monday; w <= lastN; w += 7 * interval) {
        for (const wd of days) {
          const n = w + wd - 1;
          if (n < startN) continue;
          if (n > lastN) return;
          if (emit(fromDayNum(n))) return;
        }
      }
      return;
    }
    case 'month': {
      for (let i = 0; ; i += interval) {
        const y = sy + Math.floor((sm - 1 + i) / 12);
        const m = ((sm - 1 + i) % 12) + 1;
        if (keyOf(y, m, 1) > last) return;
        const d = monthDay(r, y, m);
        if (d == null) continue;
        const k = keyOf(y, m, d);
        if (k < start) continue;
        if (k > last) return;
        if (emit(k)) return;
      }
    }
    case 'year': {
      const m = r.month ?? sm;
      const dom = r.day_of_month ?? parts(start)[2];
      for (let y = sy; ; y += interval) {
        if (keyOf(y, 1, 1) > last) return;
        const k = keyOf(y, m, Math.min(dom, daysInMonth(y, m)));
        if (k < start) continue;
        if (k > last) return;
        if (emit(k)) return;
      }
    }
  }
}

/** Every day the rule gives from `from` to `to`, both inclusive. */
export function occurrencesBetween(r: RepeatPattern & { ended_on?: string | null }, from: string, to: string): string[] {
  const out: string[] = [];
  if (to < from) return out;
  walk(r, to, (d) => {
    if (d >= from) out.push(d);
  });
  return out;
}

/** Does the rule give this day? */
export function occursOn(r: RepeatPattern & { ended_on?: string | null }, day: string): boolean {
  let hit = false;
  walk(r, day, (d) => {
    if (d === day) hit = true;
  });
  return hit;
}

/** The first day the rule gives on or after `from` (searching up to 20 periods ahead), or null. */
export function firstOccurrenceOnOrAfter(r: RepeatPattern & { ended_on?: string | null }, from: string): string | null {
  const [y, m, d] = parts(from);
  const years = r.unit === 'year' ? 20 * Math.max(1, r.interval) : Math.ceil((20 * Math.max(1, r.interval)) / 12) + 1;
  const until = keyOf(y + years, m, Math.min(d, 28));
  let found: string | null = null;
  walk(r, until, (day) => {
    if (day >= from) {
      found = day;
      return true;
    }
  });
  return found;
}

/** How many days the rule gave before `day`. */
function countBefore(r: RepeatPattern, day: string): number {
  let n = 0;
  walk(r, day, (d) => {
    if (d < day) n += 1;
  });
  return n;
}

// ---------- building rules ----------

const BLANK = {
  weekdays: [] as number[],
  month_mode: null,
  day_of_month: null,
  nth: null,
  weekday: null,
  month: null,
  ends_type: 'never' as EndsType,
  end_date: null,
  count: null,
};

/** Custom: the rule for a unit, worked out from the day (used when the unit changes). */
export function ruleForUnit(unit: RepeatUnit, day: string): RepeatPattern {
  const [, m, d] = parts(day);
  switch (unit) {
    case 'day':
      return { ...BLANK, start_date: day, interval: 1, unit };
    case 'week':
      return { ...BLANK, start_date: day, interval: 1, unit, weekdays: [isoWeekdayOf(day)] };
    case 'month':
      return { ...BLANK, start_date: day, interval: 1, unit, month_mode: 'day_of_month', day_of_month: d };
    case 'year':
      return { ...BLANK, start_date: day, interval: 1, unit, month: m, day_of_month: d };
  }
}

/** A stored rule from a pattern: named, starting on `startDate`, not ended. */
export function newRule(p: RepeatPattern, text: string, startDate: string): RepeatRule {
  return { ...p, start_date: startDate, text, ended_on: null };
}

/**
 * Menu → Repeating tasks → "Add a repeating task" (owner change, 5 Dec 2026): the typed text
 * and the rhythm from the Repeat sheet become a rule that starts today. No text, or
 * "Does not repeat", makes nothing.
 */
export function ruleFromMenu(text: string, pattern: RepeatPattern | null, today: string): RepeatRule | null {
  const t = text.trim();
  if (!t || !pattern) return null;
  return newRule(pattern, t, today);
}

export type ReadyKey = 'none' | 'day' | 'weekday' | 'week' | 'month_day' | 'month_nth' | 'year';
export type ReadyChoice = { key: ReadyKey; label: string; rule: RepeatPattern | null };

/** The nth weekday of a day as used by the ready choice: "last" when it is the last one. */
function nthFor(day: string): number {
  return isLastOfMonth(day) ? -1 : nthOfMonth(day);
}

/** Level 1 of the Repeat sheet: seven ready choices worked out from the day the task is on. */
export function readyChoices(day: string): ReadyChoice[] {
  const [, m, d] = parts(day);
  const wd = isoWeekdayOf(day);
  const nth = nthFor(day);
  return [
    { key: 'none', label: 'Does not repeat', rule: null },
    { key: 'day', label: 'Every day', rule: ruleForUnit('day', day) },
    {
      key: 'weekday',
      label: 'Every weekday (Monday to Friday)',
      rule: { ...ruleForUnit('week', day), weekdays: [1, 2, 3, 4, 5] },
    },
    { key: 'week', label: `Every week on ${WEEKDAY_NAMES[wd - 1]}`, rule: ruleForUnit('week', day) },
    { key: 'month_day', label: `Every month on the ${ordinal(d)}`, rule: ruleForUnit('month', day) },
    {
      key: 'month_nth',
      label: `Every month on the ${NTH_WORDS[nth]} ${WEEKDAY_NAMES[wd - 1]}`,
      rule: { ...ruleForUnit('month', day), month_mode: 'nth_weekday', day_of_month: null, nth, weekday: wd },
    },
    { key: 'year', label: `Every year on ${d} ${MONTH_NAMES[m - 1]}`, rule: ruleForUnit('year', day) },
  ];
}

/** What a rule means, ignoring its name and start (two rules with the same key give the same days). */
function patternKey(p: RepeatPattern): string {
  const iv = Math.max(1, p.interval);
  let what = '';
  switch (p.unit) {
    case 'day':
      break;
    case 'week':
      what = [...new Set(p.weekdays)].sort().join(',');
      break;
    case 'month': {
      const mode = p.month_mode ?? 'day_of_month';
      what = mode === 'day_of_month' ? `d${p.day_of_month}` : mode === 'nth_weekday' ? `n${p.nth}w${p.weekday}` : 'last';
      break;
    }
    case 'year':
      what = `${p.month}-${p.day_of_month}`;
      break;
  }
  const ends = p.ends_type === 'on_date' ? `until ${p.end_date}` : p.ends_type === 'after_count' ? `x${p.count}` : 'never';
  return `${p.unit}/${iv}/${what}/${ends}`;
}

export function samePattern(a: RepeatPattern, b: RepeatPattern): boolean {
  return patternKey(a) === patternKey(b);
}

/** Which radio row is on when the sheet opens: a ready choice, "none", or "custom". */
export function matchReadyChoice(r: RepeatPattern | null, day: string): ReadyKey | 'custom' {
  if (!r) return 'none';
  const hit = readyChoices(day).find((c) => c.rule && samePattern(c.rule, r));
  return hit ? hit.key : 'custom';
}

// ---------- words ----------

function joinAnd(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function isWorkweek(p: RepeatPattern): boolean {
  return [...new Set(p.weekdays)].sort().join(',') === '1,2,3,4,5';
}

/** "1 April 2030". */
export function formatLongDate(key: string): string {
  const [y, m, d] = parts(key);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

/** The sentence: "Every 2 weeks on Monday and Thursday, 10 times". Also the value of "Repeat…". */
export function describeRule(p: RepeatPattern): string {
  const iv = Math.max(1, p.interval);
  const every = (unit: string) => (iv === 1 ? `Every ${unit}` : `Every ${iv} ${unit}s`);
  let s: string;
  switch (p.unit) {
    case 'day':
      s = every('day');
      break;
    case 'week': {
      if (iv === 1 && isWorkweek(p)) {
        s = 'Every weekday';
        break;
      }
      const days = (p.weekdays.length ? [...new Set(p.weekdays)].sort() : [isoWeekdayOf(p.start_date)]).map(
        (w) => WEEKDAY_NAMES[w - 1],
      );
      s = `${every('week')} on ${joinAnd(days)}`;
      break;
    }
    case 'month':
      s = `${every('month')} on the ${monthWhat(p)}`;
      break;
    case 'year': {
      const [, sm, sd] = parts(p.start_date);
      s = `${every('year')} on ${p.day_of_month ?? sd} ${MONTH_NAMES[(p.month ?? sm) - 1]}`;
      break;
    }
  }
  if (p.ends_type === 'after_count' && p.count) s += p.count === 1 ? ', once' : `, ${p.count} times`;
  if (p.ends_type === 'on_date' && p.end_date) s += `, until ${formatLongDate(p.end_date)}`;
  return s;
}

/** "1st", "first Thursday", "last day". */
function monthWhat(p: RepeatPattern): string {
  const mode = p.month_mode ?? 'day_of_month';
  if (mode === 'last_day') return 'last day';
  if (mode === 'nth_weekday') return `${NTH_WORDS[p.nth ?? 1]} ${WEEKDAY_NAMES[(p.weekday ?? 1) - 1]}`;
  return ordinal(p.day_of_month ?? 1);
}

/** The short rhythm in small grey text on a card line or list row: "every month, 1st". */
export function shortRhythm(p: RepeatPattern): string {
  const iv = Math.max(1, p.interval);
  switch (p.unit) {
    case 'day':
      return iv === 1 ? 'every day' : `every ${iv} days`;
    case 'week': {
      if (iv > 1) return `every ${iv} weeks`;
      if (isWorkweek(p)) return 'weekdays';
      const days = p.weekdays.length ? [...new Set(p.weekdays)].sort() : [isoWeekdayOf(p.start_date)];
      if (days.length === 7) return 'every day';
      if (days.length === 1) return `every ${WEEKDAY_NAMES[days[0] - 1]}`;
      return `every ${days.map((w) => WEEKDAY_SHORT[w - 1]).join(', ')}`;
    }
    case 'month': {
      if (iv > 1) return `every ${iv} months`;
      const mode = p.month_mode ?? 'day_of_month';
      if (mode === 'last_day') return 'every month, last day';
      if (mode === 'nth_weekday') {
        const n = p.nth ?? 1;
        return `every month, ${n === -1 ? 'last' : ordinal(n)} ${WEEKDAY_SHORT[(p.weekday ?? 1) - 1]}`;
      }
      return `every month, ${ordinal(p.day_of_month ?? 1)}`;
    }
    case 'year': {
      if (iv > 1) return `every ${iv} years`;
      const [, sm, sd] = parts(p.start_date);
      return `every year, ${p.day_of_month ?? sd} ${MONTH_NAMES[(p.month ?? sm) - 1].slice(0, 3)}`;
    }
  }
}

/**
 * Menu → Repeating tasks, grouped by how often (owner, 22 Dec 2026). The heading says how often,
 * so a row only needs the day. Custom rhythms get a heading of their own ("Every 2 weeks") and
 * all headings run from most to least often.
 */
export type RepeatGroupInfo = {
  heading: string;
  /** About how many days between two times: the order of the headings. */
  days: number;
  /** The day, on the right of the row: "Friday", "the 1st", "16 Oct"; '' when there is none. */
  when: string;
  /** Order within a group: calendar order, so the list does not shift from day to day. */
  order: number;
};

const UNIT_DAYS: Record<RepeatUnit, number> = { day: 1, week: 7, month: 30.44, year: 365.25 };

export function repeatGroup(p: RepeatPattern): RepeatGroupInfo {
  const iv = Math.max(1, p.interval);
  const info = (unit: RepeatUnit, when: string, order: number): RepeatGroupInfo => ({
    heading: iv === 1 ? `Every ${unit}` : `Every ${iv} ${unit}s`,
    days: UNIT_DAYS[unit] * iv,
    when,
    order,
  });
  switch (p.unit) {
    case 'day':
      return info('day', '', 0);
    case 'week': {
      const days = p.weekdays.length ? [...new Set(p.weekdays)].sort((a, b) => a - b) : [isoWeekdayOf(p.start_date)];
      if (days.length === 7) return iv === 1 ? info('day', '', 0) : info('week', 'Mon to Sun', 1);
      if (days.join() === '1,2,3,4,5') return info('week', 'Mon to Fri', 1);
      if (days.length === 1) return info('week', WEEKDAY_NAMES[days[0] - 1], days[0]);
      return info('week', days.map((w) => WEEKDAY_SHORT[w - 1]).join(', '), days[0]);
    }
    case 'month': {
      const mode = p.month_mode ?? 'day_of_month';
      if (mode === 'last_day') return info('month', 'last day', 32);
      if (mode === 'nth_weekday') {
        const n = p.nth ?? 1;
        const wd = p.weekday ?? 1;
        return info('month', `${n === -1 ? 'last' : ordinal(n)} ${WEEKDAY_SHORT[wd - 1]}`, (n === -1 ? 4 : n - 1) * 7 + wd / 10);
      }
      const d = p.day_of_month ?? 1;
      return info('month', `the ${ordinal(d)}`, d);
    }
    case 'year': {
      const [, sm, sd] = parts(p.start_date);
      const m = p.month ?? sm;
      const d = p.day_of_month ?? sd;
      return info('year', `${d} ${MONTH_NAMES[m - 1].slice(0, 3)}`, m * 100 + d);
    }
  }
}

/** The rules under their headings, most often first; equal days keep the order they were made in. */
export function groupByRhythm<T extends { rule: RepeatPattern }>(
  items: T[],
): { heading: string; items: (T & { when: string })[] }[] {
  const groups = new Map<string, { heading: string; days: number; rows: { item: T & { when: string }; order: number }[] }>();
  for (const item of items) {
    const g = repeatGroup(item.rule);
    const group = groups.get(g.heading) ?? { heading: g.heading, days: g.days, rows: [] };
    group.rows.push({ item: { ...item, when: g.when }, order: g.order });
    groups.set(g.heading, group);
  }
  return [...groups.values()]
    .sort((a, b) => a.days - b.days)
    .map((g) => ({ heading: g.heading, items: g.rows.sort((a, b) => a.order - b.order).map((r) => r.item) }));
}

/** Month "On" rows in Custom: "The 1st", "The first Thursday" (worked out from the day). */
export function monthOptions(day: string): { dayOfMonth: number; nth: number; weekday: number; nthLabel: string } {
  const [, , d] = parts(day);
  const wd = isoWeekdayOf(day);
  const nth = nthFor(day);
  return { dayOfMonth: d, nth, weekday: wd, nthLabel: `The ${NTH_WORDS[nth]} ${WEEKDAY_NAMES[wd - 1]}` };
}

export const WEEKDAY_TOGGLES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export { MONTH_NAMES, WEEKDAY_NAMES };

// ---------- copies, changes, stopping ----------

type CopyKey = { repeat_rule_id: string | null; occurrence_date: string | null };
/** A new copy; a copy of a rule Claude added is "from Claude" too. */
export type NewCopy = { repeat_rule_id: string; text: string; occurrence_date: string; source: 'owner' | 'claude' };

/**
 * The copies to create when a day is opened or reached (never ahead of that). A copy is made
 * when the rule gives that day and there is no copy (done, moved, deleted or not) and no
 * exception for it yet. A passed day gets no copy of an every-day / every-weekday rule:
 * it would be dropped at midnight anyway. New copies are never the highlight.
 */
export function copiesForDay(
  rules: RepeatRule[],
  day: string,
  today: string,
  existing: CopyKey[],
  exceptions: CopyKey[],
): NewCopy[] {
  const taken = new Set([...existing, ...exceptions].map((e) => `${e.repeat_rule_id}|${e.occurrence_date}`));
  const out: NewCopy[] = [];
  for (const r of rules) {
    if (!r.id) continue;
    if (day < today && isDroppedWhenMissed(r)) continue;
    if (taken.has(`${r.id}|${day}`)) continue;
    if (!occursOn(r, day)) continue;
    out.push({ repeat_rule_id: r.id, text: r.text, occurrence_date: day, source: r.source === 'claude' ? 'claude' : 'owner' });
  }
  return out;
}

/** A copy of a repeating task as the pile-up rule needs to see it. */
export type CopyRow = {
  id: string;
  repeat_rule_id: string;
  list: 'day' | 'next' | 'someday';
  date: string | null;
  occurrence_date: string | null;
  done: boolean;
  deleted_at: string | null;
};

export type DayCopyPlan = {
  create: NewCopy[];
  /** An open earlier copy that becomes this day's line (same id and source; its old day gets a 'moved' exception). */
  move: { id: string; repeat_rule_id: string; from_occurrence: string | null }[];
  /** Extra open copies of the same rule: taken away, so the task shows once. */
  remove: string[];
};

/**
 * The copies for a day, with the pile-up rule (owner, 12 Dec 2026). For every rule that goes to
 * Next when missed (every week, month, year…; not every day / every weekday) on a day that has
 * come (today or a passed day): when an earlier copy of the same rule is still open (in Next, in
 * Someday or on an earlier card), no second line is made. That open copy becomes this day's
 * line instead, so the task shows once. Should there be more than one open copy (two phones
 * before a sync), one stays: the one already on this day, else the latest; the others go.
 * The same for every phone and the website, so they agree after a sync. Days ahead, and every
 * day / every weekday rules, get their copies as before (copiesForDay).
 */
export function planDayCopies(
  rules: RepeatRule[],
  day: string,
  today: string,
  copies: CopyRow[],
  exceptions: CopyKey[],
): DayCopyPlan {
  const plan: DayCopyPlan = { create: [], move: [], remove: [] };
  const excepted = new Set(exceptions.map((e) => `${e.repeat_rule_id}|${e.occurrence_date}`));
  const plain: RepeatRule[] = [];
  for (const r of rules) {
    if (!r.id) continue;
    if (day > today || isDroppedWhenMissed(r)) {
      plain.push(r);
      continue;
    }
    if (!occursOn(r, day)) continue;
    const mine = copies.filter((c) => c.repeat_rule_id === r.id);
    const open = mine.filter(
      (c) =>
        !c.done &&
        !c.deleted_at &&
        c.occurrence_date !== null &&
        c.occurrence_date <= day &&
        (c.list !== 'day' || (c.date !== null && c.date <= day)),
    );
    if (!open.length) {
      plain.push(r);
      continue;
    }
    // The owner already dealt with this day's copy (deleted, moved, done): leave everything.
    if (excepted.has(`${r.id}|${day}`)) continue;
    const onDay = open.filter((c) => c.list === 'day' && c.date === day);
    if (!onDay.length && mine.some((c) => c.occurrence_date === day)) continue;
    const byId = (a: CopyRow, b: CopyRow) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const keeper = onDay.length
      ? [...onDay].sort((a, b) => Number(b.occurrence_date === day) - Number(a.occurrence_date === day) || byId(a, b))[0]
      : [...open].sort((a, b) => (b.occurrence_date ?? '').localeCompare(a.occurrence_date ?? '') || byId(a, b))[0];
    if (keeper.list !== 'day' || keeper.date !== day || keeper.occurrence_date !== day) {
      plan.move.push({ id: keeper.id, repeat_rule_id: r.id, from_occurrence: keeper.occurrence_date });
    }
    for (const c of open) if (c.id !== keeper.id) plan.remove.push(c.id);
  }
  plan.create = copiesForDay(plain, day, today, copies, exceptions);
  return plan;
}

/** A change from a day on: the old rule ends the day before (past days keep their copies). */
export function stopRepeating(_r: RepeatRule, day: string): { ended_on: string } {
  return { ended_on: fromDayNum(dayNum(day) - 1) };
}

/**
 * "Stop repeating" (owner, 12 Dec 2026): the rule's last day is `day` (today, or the day of the
 * copy it was stopped from). That day and the past keep their copies; only later ones go.
 */
export function stopAfter(day: string): { ended_on: string } {
  return { ended_on: day };
}

export type RuleChangePlan =
  | { kind: 'none' }
  /** The rule started on this day (or later): change it in place. */
  | { kind: 'update'; rule: RepeatRule }
  /** End the old rule the day before and start a new one; link the day's copy to it. */
  | { kind: 'split'; ended_on: string; rule: RepeatRule }
  /** Nothing left to repeat from this day on: only end the old rule. */
  | { kind: 'end'; ended_on: string };

/** A changed Repeat from a day on (earlier days keep what they had). */
export function planRuleChange(old: RepeatRule, day: string, next: RepeatPattern, text: string): RuleChangePlan {
  if (samePattern(old, next) && text === old.text) return { kind: 'none' };
  const rule = newRule(next, text, day);
  if (old.start_date >= day) return { kind: 'update', rule };
  return { kind: 'split', ended_on: stopRepeating(old, day).ended_on, rule };
}

/**
 * Rename from a day on: same days, new name. The new rule starts on the rule's first day on
 * or after `day` (so "every 2 weeks" keeps its rhythm) and keeps only the copies left of "n times".
 */
export function planRename(old: RepeatRule, day: string, text: string): RuleChangePlan {
  if (text === old.text) return { kind: 'none' };
  if (old.start_date >= day) return { kind: 'update', rule: { ...old, text } };
  const ended_on = stopRepeating(old, day).ended_on;
  const first = firstOccurrenceOnOrAfter(old, day);
  if (!first) return { kind: 'end', ended_on };
  const rule: RepeatRule = { ...old, id: undefined, text, start_date: first, ended_on: old.ended_on };
  if (old.ends_type === 'after_count') rule.count = Math.max(0, (old.count ?? 0) - countBefore(old, first));
  return { kind: 'split', ended_on, rule };
}

/**
 * Okido item 3, the toast after a repeat is set: "Back on the 1st of every month",
 * "Back every Monday", "Back on 3 March every year". Built from the same parts as describeRule.
 */
export function backPhrase(p: RepeatPattern): string {
  const iv = Math.max(1, p.interval);
  switch (p.unit) {
    case 'day':
      return iv === 1 ? 'Back every day' : `Back every ${iv} days`;
    case 'week': {
      if (iv === 1 && isWorkweek(p)) return 'Back every weekday';
      const days = (p.weekdays.length ? [...new Set(p.weekdays)].sort() : [isoWeekdayOf(p.start_date)]).map(
        (w) => WEEKDAY_NAMES[w - 1],
      );
      if (days.length === 7) return iv === 1 ? 'Back every day' : `Back every ${iv} weeks`;
      return iv === 1 ? `Back every ${joinAnd(days)}` : `Back every ${iv} weeks on ${joinAnd(days)}`;
    }
    case 'month':
      return `Back on the ${monthWhat(p)} ${iv === 1 ? 'of every month' : `every ${iv} months`}`;
    case 'year': {
      const [, sm, sd] = parts(p.start_date);
      const on = `${p.day_of_month ?? sd} ${MONTH_NAMES[(p.month ?? sm) - 1]}`;
      return `Back on ${on} ${iv === 1 ? 'every year' : `every ${iv} years`}`;
    }
  }
}
