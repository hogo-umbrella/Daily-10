// Repeating tasks on the server (owner, 12 Dec 2026): Claude can add a task that repeats every
// week, month or year. The rule is stored once, as the phone's own repeat_rule row (a
// sync_record), and the phone makes each day's line from it. The server never makes those lines;
// it only reads the rules to show them in list_day and list_repeating.
//
// The maths is a port of the phone's src/lib/repeat.ts (walk, occursOn, the words), so the server
// and the phone agree on every day: a date a month does not have (29th to 31st) falls on that
// month's last day, and 29 February falls on 28 February in a year without it.
// Pure TypeScript, no database here: tested in test/repeatRules.test.ts.

export type RepeatUnit = 'day' | 'week' | 'month' | 'year';
export type MonthMode = 'day_of_month' | 'nth_weekday' | 'last_day';
export type EndsType = 'never' | 'on_date' | 'after_count';

/** A repeat rule as the phone stores it (weekdays parsed: ISO 1 = Monday … 7 = Sunday). */
export type ServerRule = {
  id: string;
  text: string;
  start_date: string;
  interval: number;
  unit: RepeatUnit;
  weekdays: number[];
  month_mode: MonthMode | null;
  day_of_month: number | null;
  nth: number | null;
  weekday: number | null;
  month: number | null;
  ends_type: EndsType;
  end_date: string | null;
  count: number | null;
  /** Set by "Stop repeating" on the phone: the last day the rule still counts. */
  ended_on: string | null;
  source: 'owner' | 'claude';
};

/** What Claude may ask for. */
export type ClaudeRepeat = 'weekly' | 'monthly' | 'yearly';
export const CLAUDE_REPEATS = ['weekly', 'monthly', 'yearly'] as const;

// ---------- calendar helpers (whole days, no time zones) ----------

const DAY_MS = 86_400_000;
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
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
export function isoWeekdayOf(key: string): number {
  return isoOfDayNum(dayNum(key));
}
function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}
function daysInMonth(y: number, m: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}
function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

type Pattern = Omit<ServerRule, 'id' | 'text' | 'source'>;

/** The day a monthly rule gives in month m of year y (null when there is none). */
function monthDay(p: Pattern, y: number, m: number): number | null {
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

function lastPossibleDay(r: Pattern): string | null {
  let last: string | null = null;
  if (r.ends_type === 'on_date' && r.end_date) last = r.end_date;
  if (r.ended_on && (!last || r.ended_on < last)) last = r.ended_on;
  return last;
}

/** Walk the rule's days in order from its start up to `until` (inclusive). `visit` returns true to stop. */
function walk(r: Pattern, until: string, visit: (day: string) => boolean | void) {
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

/** Does the rule give this day? */
export function occursOn(r: Pattern, day: string): boolean {
  let hit = false;
  walk(r, day, (d) => {
    if (d === day) hit = true;
  });
  return hit;
}

/** Every day the rule gives from `from` to `to`, both inclusive. */
export function occurrencesBetween(r: Pattern, from: string, to: string): string[] {
  const out: string[] = [];
  if (to < from) return out;
  walk(r, to, (d) => {
    if (d >= from) out.push(d);
  });
  return out;
}

/** The first day the rule gives on or after `from` (searching up to 20 periods ahead), or null. */
export function firstOccurrenceOnOrAfter(r: Pattern, from: string): string | null {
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

/** Still running from `today` on (as Menu → Repeating tasks on the phone): not stopped, a day still to come. */
export function ruleIsActive(r: Pattern, today: string): boolean {
  if (r.ended_on && r.ended_on <= today) return false;
  return firstOccurrenceOnOrAfter(r, today) !== null;
}

/** "Every day" and "every weekday" copies are dropped when missed (the phone's midnight rule). */
export function isDroppedWhenMissed(r: Pick<ServerRule, 'interval' | 'unit' | 'weekdays'>): boolean {
  if (r.interval !== 1) return false;
  if (r.unit === 'day') return true;
  if (r.unit === 'week') return [...r.weekdays].sort().join(',') === '1,2,3,4,5';
  return false;
}

// ---------- words ----------

function joinAnd(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** "every year on 1 December", "every week on Monday", "every month on the 31st" (the phone's sentence, lower case). */
export function describeRule(p: Pattern): string {
  const iv = Math.max(1, p.interval);
  const every = (unit: string) => (iv === 1 ? `every ${unit}` : `every ${iv} ${unit}s`);
  let s: string;
  switch (p.unit) {
    case 'day':
      s = every('day');
      break;
    case 'week': {
      const set = [...new Set(p.weekdays)].sort();
      if (iv === 1 && set.join(',') === '1,2,3,4,5') {
        s = 'every weekday';
        break;
      }
      const days = (set.length ? set : [isoWeekdayOf(p.start_date)]).map((w) => WEEKDAY_NAMES[w - 1]);
      s = `${every('week')} on ${joinAnd(days)}`;
      break;
    }
    case 'month': {
      const mode = p.month_mode ?? 'day_of_month';
      const what =
        mode === 'last_day'
          ? 'last day'
          : mode === 'nth_weekday'
            ? `${NTH_WORDS[p.nth ?? 1]} ${WEEKDAY_NAMES[(p.weekday ?? 1) - 1]}`
            : ordinal(p.day_of_month ?? 1);
      s = `${every('month')} on the ${what}`;
      break;
    }
    case 'year': {
      const [, sm, sd] = parts(p.start_date);
      s = `${every('year')} on ${p.day_of_month ?? sd} ${MONTH_NAMES[(p.month ?? sm) - 1]}`;
      break;
    }
    default:
      s = 'repeats';
  }
  if (p.ends_type === 'after_count' && p.count) s += p.count === 1 ? ', once' : `, ${p.count} times`;
  if (p.ends_type === 'on_date' && p.end_date) {
    const [y, m, d] = parts(p.end_date);
    s += `, until ${d} ${MONTH_NAMES[m - 1]} ${y}`;
  }
  return s;
}

// ---------- the phone's row ----------

const UNITS: readonly string[] = ['day', 'week', 'month', 'year'];
const MODES: readonly string[] = ['day_of_month', 'nth_weekday', 'last_day'];
const ENDS: readonly string[] = ['never', 'on_date', 'after_count'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const int = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Math.round(Number(v)) : null);
const dateOrNull = (v: unknown): string | null => (typeof v === 'string' && DATE_RE.test(v) ? v : null);

/**
 * A stored repeat_rule record (the phone's row as JSON) as a rule, or null when it cannot be
 * read (then it is left out, never guessed). weekdays is JSON text on the phone.
 */
export function ruleFromRecord(id: string, data: Record<string, unknown>): ServerRule | null {
  if (typeof data.text !== 'string' || !DATE_RE.test(String(data.start_date))) return null;
  if (!UNITS.includes(String(data.unit))) return null;
  let weekdays: number[] = [];
  try {
    const w = typeof data.weekdays === 'string' ? JSON.parse(data.weekdays) : (data.weekdays ?? []);
    if (Array.isArray(w)) weekdays = w.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
  } catch {
    weekdays = [];
  }
  const mode = data.month_mode == null ? null : String(data.month_mode);
  const ends = String(data.ends_type ?? 'never');
  return {
    id,
    text: data.text,
    start_date: String(data.start_date),
    interval: Math.max(1, int(data.interval) ?? 1),
    unit: data.unit as RepeatUnit,
    weekdays,
    month_mode: mode && MODES.includes(mode) ? (mode as MonthMode) : null,
    day_of_month: int(data.day_of_month),
    nth: int(data.nth),
    weekday: int(data.weekday),
    month: int(data.month),
    ends_type: ENDS.includes(ends) ? (ends as EndsType) : 'never',
    end_date: dateOrNull(data.end_date),
    count: int(data.count),
    ended_on: dateOrNull(data.ended_on),
    source: data.source === 'claude' ? 'claude' : 'owner',
  };
}

/**
 * The phone's repeat_rule row for a rule Claude adds: every column the phone has (NOT NULL ones
 * filled), in the phone's encoding, so the phone stores it as if it had made it. The first
 * occurrence is `date`; the rhythm follows from it (the phone's "Every week on Monday",
 * "Every month on the 1st", "Every year on 1 December" ready choices).
 */
export function claudeRuleRecord(id: string, text: string, date: string, repeat: ClaudeRepeat, iso: string): Record<string, unknown> {
  const [, m, d] = parts(date);
  const base = {
    id,
    created_at: iso,
    updated_at: iso,
    text,
    start_date: date,
    interval: 1,
    weekdays: '[]',
    month_mode: null as string | null,
    day_of_month: null as number | null,
    nth: null,
    weekday: null,
    month: null as number | null,
    ends_type: 'never',
    end_date: null,
    count: null,
    ended_on: null,
    card_order: null,
    source: 'claude',
  };
  if (repeat === 'weekly') return { ...base, unit: 'week', weekdays: JSON.stringify([isoWeekdayOf(date)]) };
  if (repeat === 'monthly') return { ...base, unit: 'month', month_mode: 'day_of_month', day_of_month: d };
  return { ...base, unit: 'year', month: m, day_of_month: d };
}

/** The same text, ignoring case and spaces around it. */
export const sameText = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
