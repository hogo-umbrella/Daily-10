import {
  highlightChoices,
  claudeShowTarget,
  lineFor,
  numberWord,
  pickTodayOkido,
  previousOpenDay,
  tickToast,
  TIPS,
  WEB_TIPS,
  type TodayFacts,
} from '../okidoToday';
import { OKIDO_LIMITS } from '../okido';
import { backPhrase, type RepeatPattern } from '../repeat';

const open = (n: number, extra: Partial<{ done: boolean; isHabit: boolean; highlight: boolean; skipped: boolean }> = {}) =>
  Array.from({ length: n }, () => ({ done: false, isHabit: false, highlight: false, ...extra }));

const facts = (f: Partial<TodayFacts> = {}): TodayFacts => ({
  isToday: true,
  lines: [{ done: false, isHabit: false, highlight: true }],
  maxLines: 10,
  yesterdayHighlightOpen: false,
  syncFailed: false,
  claudeAdded: 0,
  daysSincePreviousOpen: 1,
  nextCount: 0,
  nextSeenToday: false,
  daysSinceInstall: 30,
  ...f,
});

const lineId = (f: Partial<TodayFacts>) => {
  const o = pickTodayOkido(facts(f));
  return o?.kind === 'line' ? o.line.id : o?.kind ?? null;
};

describe('numberWord', () => {
  it('spells numbers up to twelve and uses digits above', () => {
    expect(numberWord(3, true)).toBe('Three');
    expect(numberWord(2)).toBe('two');
    expect(numberWord(12)).toBe('twelve');
    expect(numberWord(13)).toBe('13');
  });
});

describe('the Okido line on Today', () => {
  it('shows nothing on another day', () => {
    expect(pickTodayOkido(facts({ isToday: false, syncFailed: true }))).toBeNull();
  });

  it('follows the priority 17, 18, 2, 4, 1, 5 (no A1)', () => {
    const all: Partial<TodayFacts> = {
      yesterdayHighlightOpen: true,
      syncFailed: true,
      claudeAdded: 2,
      daysSincePreviousOpen: 5,
      nextCount: 4,
      lines: open(3),
      daysSinceInstall: 0,
    };
    expect(lineId(all)).toBe('17');
    expect(lineId({ ...all, yesterdayHighlightOpen: false })).toBe('18');
    expect(lineId({ ...all, yesterdayHighlightOpen: false, syncFailed: false })).toBe('2');
    expect(lineId({ ...all, yesterdayHighlightOpen: false, syncFailed: false, claudeAdded: 0 })).toBe('4');
    expect(lineId({ ...all, yesterdayHighlightOpen: false, syncFailed: false, claudeAdded: 0, nextCount: 0 })).toBe('1');
    expect(lineId({ lines: [...open(2), { done: false, isHabit: false, highlight: true }], daysSinceInstall: 0 })).toBe('5');
    expect(lineId({ lines: [...open(2), { done: false, isHabit: false, highlight: true }] })).toBeNull();
  });

  it('writes the texts as in okido-lines.json, with numbers as words', () => {
    expect(lineFor('17', facts({ yesterdayHighlightOpen: true }))).toEqual({
      id: '17', mood: 'sad', text: 'Yesterday’s highlight is open.', action: { label: 'To today' },
    });
    expect(lineFor('18', facts({ syncFailed: true }))?.text).toBe('Not synced. Your tasks are safe.');
    expect(lineFor('2', facts({ claudeAdded: 2 }))?.text).toBe('Claude added two tasks.');
    expect(lineFor('2', facts({ claudeAdded: 1 }))?.text).toBe('Claude added a task.');
    expect(lineFor('4', facts({ daysSincePreviousOpen: 3, nextCount: 5 }))?.text).toBe('Five tasks waited in Next.');
    expect(lineFor('1', facts({ lines: open(2) }))?.action?.label).toBe('Choose one');
  });

  it('keeps every line within its limit', () => {
    const f = facts({ yesterdayHighlightOpen: true, syncFailed: true, claudeAdded: 11, daysSincePreviousOpen: 9, nextCount: 12, lines: [] });
    for (const id of ['17', '18', '2', '4', '1', '5'] as const) {
      const l = lineFor(id, { ...f, daysSinceInstall: 1 });
      if (!l) continue;
      expect(l.text.length).toBeLessThanOrEqual(l.action ? OKIDO_LIMITS.withAction : OKIDO_LIMITS.withoutAction);
      if (l.action) expect(l.action.label.length).toBeLessThanOrEqual(OKIDO_LIMITS.action);
    }
  });

  it('4: only after three or more days away, with tasks in Next, until Open Next is used', () => {
    expect(lineFor('4', facts({ daysSincePreviousOpen: 2, nextCount: 5 }))).toBeNull();
    expect(lineFor('4', facts({ daysSincePreviousOpen: null, nextCount: 5 }))).toBeNull();
    expect(lineFor('4', facts({ daysSincePreviousOpen: 3, nextCount: 0 }))).toBeNull();
    expect(lineFor('4', facts({ daysSincePreviousOpen: 3, nextCount: 5, nextSeenToday: true }))).toBeNull();
  });

  it('1: open lines but no highlight; habit lines count too', () => {
    expect(lineFor('1', facts({ lines: open(2) }))).not.toBeNull();
    expect(lineFor('1', facts({ lines: [...open(2), { done: false, isHabit: false, highlight: true }] }))).toBeNull();
    expect(lineFor('1', facts({ lines: open(2, { isHabit: true }) }))).not.toBeNull();
    expect(lineFor('1', facts({ lines: open(2, { isHabit: true, skipped: true }) }))).toBeNull();
    expect(lineFor('1', facts({ lines: open(2, { done: true }) }))).toBeNull();
  });

  it('5: one tip a day on the first three days, then never again', () => {
    expect(lineFor('5', facts({ daysSinceInstall: 0 }))?.text).toBe(TIPS[0]);
    expect(lineFor('5', facts({ daysSinceInstall: 1 }))?.text).toBe('Swipe left for tomorrow.');
    expect(lineFor('5', facts({ daysSinceInstall: 2 }))?.text).toBe(TIPS[2]);
    expect(lineFor('5', facts({ daysSinceInstall: 1, web: true }))?.text).toBe('Press ? to see every key.');
    expect(WEB_TIPS).toHaveLength(TIPS.length);
    expect(lineFor('5', facts({ daysSinceInstall: 3 }))).toBeNull();
    expect(lineFor('5', facts({ daysSinceInstall: null }))).toBeNull();
  });

  it('A1 is gone: nothing else applies, so no line', () => {
    expect(lineId({ lines: [] })).toBeNull();
    expect(lineId({ lines: [...open(2), { done: false, isHabit: false, highlight: true }] })).toBeNull();
  });

  it('A4: every line done shows "All n done." instead of a line', () => {
    expect(pickTodayOkido(facts({ lines: open(9, { done: true }), syncFailed: true }))).toEqual({
      kind: 'allDone',
      title: 'All nine done.',
      subtext: 'Nice day. See you tomorrow.',
    });
  });
});

describe('highlightChoices', () => {
  it('lists every open line in card order, habits included; done and skipped left out', () => {
    const lines = [
      { id: 'a', done: false, habit: true },
      { id: 'b', done: true },
      { id: 'c', done: false, skipped: true, habit: true },
      { id: 'd', done: false },
      { id: 'e', done: false, repeat: true },
    ];
    expect(highlightChoices(lines).map((l) => l.id)).toEqual(['a', 'd', 'e']);
  });
});

describe('previousOpenDay', () => {
  const localDay = (iso: string) => iso.slice(0, 10);
  it('counts only rows written on their own day, before today', () => {
    const rows = [
      { date: '2026-12-01', opened_at: '2026-12-01T08:00:00Z' },
      { date: '2026-12-05', opened_at: '2026-12-05T08:00:00Z' },
      // passed days filled in at the next open
      { date: '2026-12-06', opened_at: '2026-12-09T08:00:00Z' },
      // a day ahead, reached by swiping
      { date: '2026-12-10', opened_at: '2026-12-05T09:00:00Z' },
      { date: '2026-12-09', opened_at: '2026-12-09T08:00:00Z' },
    ];
    expect(previousOpenDay(rows, '2026-12-09', localDay)).toBe('2026-12-05');
    expect(previousOpenDay(rows, '2026-12-12', localDay)).toBe('2026-12-09');
    expect(previousOpenDay([], '2026-12-12', localDay)).toBeNull();
  });
});

describe('claudeShowTarget', () => {
  it('goes to the day when all are on one day, otherwise Next', () => {
    expect(claudeShowTarget([{ list: 'day', date: '2026-12-12' }, { list: 'day', date: '2026-12-12' }])).toEqual({ kind: 'day', date: '2026-12-12' });
    expect(claudeShowTarget([{ list: 'day', date: '2026-12-12' }, { list: 'next', date: null }])).toEqual({ kind: 'next' });
    expect(claudeShowTarget([{ list: 'day', date: '2026-12-14' }, { list: 'day', date: '2026-12-13' }])).toEqual({ kind: 'day', date: '2026-12-13' });
    expect(claudeShowTarget([{ list: 'someday', date: null }])).toEqual({ kind: 'someday' });
    expect(claudeShowTarget([])).toBeNull();
  });
});

describe('tickToast', () => {
  it('the highlight wins over a habit line; unticking shows nothing', () => {
    expect(tickToast({ done: false, highlight: true, isHabit: true })).toBe('highlight');
    expect(tickToast({ done: false, highlight: false, isHabit: true })).toBe('habit');
    expect(tickToast({ done: false, highlight: false, isHabit: false })).toBeNull();
    expect(tickToast({ done: true, highlight: true, isHabit: false })).toBeNull();
  });
});

describe('backPhrase (toast after setting a repeat)', () => {
  const p = (x: Partial<RepeatPattern>): RepeatPattern => ({
    start_date: '2027-04-01', interval: 1, unit: 'day', weekdays: [], month_mode: null, day_of_month: null,
    nth: null, weekday: null, month: null, ends_type: 'never', end_date: null, count: null, ...x,
  });
  it('says when it comes back', () => {
    expect(backPhrase(p({ unit: 'month', month_mode: 'day_of_month', day_of_month: 1 }))).toBe('Back on the 1st of every month');
    expect(backPhrase(p({ unit: 'month', month_mode: 'nth_weekday', nth: 1, weekday: 4 }))).toBe('Back on the first Thursday of every month');
    expect(backPhrase(p({ unit: 'month', month_mode: 'last_day', interval: 3 }))).toBe('Back on the last day every 3 months');
    expect(backPhrase(p({ unit: 'day' }))).toBe('Back every day');
    expect(backPhrase(p({ unit: 'week', weekdays: [1] }))).toBe('Back every Monday');
    expect(backPhrase(p({ unit: 'week', weekdays: [1, 2, 3, 4, 5] }))).toBe('Back every weekday');
    expect(backPhrase(p({ unit: 'week', interval: 2, weekdays: [1, 4] }))).toBe('Back every 2 weeks on Monday and Thursday');
    expect(backPhrase(p({ unit: 'year', month: 3, day_of_month: 3 }))).toBe('Back on 3 March every year');
  });
});
