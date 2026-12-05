import {
  blankHabitDraft,
  deleteResolutionText,
  draftProblem,
  habitChange,
  habitRhythmShort,
  linesToRemove,
  normaliseDraft,
  onCardLabel,
  placeNewHabitLines,
  resolutionSubtitle,
  rhythmChanged,
  setAsideLine,
  type HabitLineState,
} from '../resolutions';
import { habitsForDay } from '../habits';
import type { Habit } from '../types';

const line = (id: string, habit_id: string, extra: Partial<HabitLineState> = {}): HabitLineState => ({
  id, habit_id, done: false, skipped: false, choice_text: null, is_highlight: false, deleted_at: null, ...extra,
});

describe('habit rhythm text', () => {
  it('reads like the Menu rows', () => {
    expect(habitRhythmShort({ rhythm_type: 'daily', times_per_week: null, weekdays: [] })).toBe('every day');
    expect(habitRhythmShort({ rhythm_type: 'times_per_week', times_per_week: 3, weekdays: [] })).toBe('3 times a week');
    expect(habitRhythmShort({ rhythm_type: 'times_per_week', times_per_week: 1, weekdays: [] })).toBe('once a week');
    expect(habitRhythmShort({ rhythm_type: 'set_days', times_per_week: null, weekdays: [1, 2, 3, 4, 5] })).toBe('5 days a week');
    expect(habitRhythmShort({ rhythm_type: 'set_days', times_per_week: null, weekdays: [3] })).toBe('every Wednesday');
    expect(habitRhythmShort({ rhythm_type: 'set_days', times_per_week: null, weekdays: [1, 2, 3, 4, 5, 6, 7] })).toBe('every day');
  });
  it('labels the card preview', () => {
    expect(onCardLabel({ rhythm_type: 'daily', times_per_week: 3 })).toBe('On your card');
    expect(onCardLabel({ rhythm_type: 'times_per_week', times_per_week: 3 })).toBe('On your card, until the week’s three are done');
  });
});

describe('habit drafts', () => {
  it('needs a name, and at least one day for set days', () => {
    const d = blankHabitDraft();
    expect(draftProblem(d)).toBe('Give the habit a name.');
    expect(draftProblem({ ...d, card_text: 'Run', rhythm_type: 'set_days' })).toBe('Pick at least one day.');
    expect(draftProblem({ ...d, card_text: 'Run', rhythm_type: 'set_days', weekdays: [2] })).toBeNull();
  });
  it('keeps only the fields the rhythm uses and drops blank choices', () => {
    const n = normaliseDraft({
      card_text: '  Sport ', rhythm_type: 'times_per_week', times_per_week: 12, weekdays: [3],
      needs_choice: true, choices: [{ text: 'Padel' }, { text: '  ' }],
    });
    expect(n).toEqual({
      card_text: 'Sport', rhythm_type: 'times_per_week', times_per_week: 7, weekdays: [],
      needs_choice: true, choices: [{ text: 'Padel', time: null }],
    });
  });
  it('records a change only when something changed', () => {
    const a = { ...blankHabitDraft(), card_text: 'Run' };
    expect(habitChange(a, { ...a, card_text: 'Run ' })).toBeNull();
    const c = habitChange(a, { ...a, rhythm_type: 'times_per_week', times_per_week: 2 });
    expect(c?.before.rhythm_type).toBe('daily');
    expect(c?.after.times_per_week).toBe(2);
    expect(rhythmChanged(a, { ...a, card_text: 'Jog' })).toBe(false);
    expect(rhythmChanged(a, { ...a, rhythm_type: 'set_days', weekdays: [1] })).toBe(true);
  });
});

describe('texts', () => {
  it('Change… sheet and Not this year', () => {
    expect(resolutionSubtitle(2)).toBe('A resolution, with 2 habits');
    expect(resolutionSubtitle(1)).toBe('A resolution, with 1 habit');
    expect(setAsideLine(2, '2026-12-04T10:00:00.000Z')).toBe('2 habits · set aside 4 December');
    expect(deleteResolutionText(2)).toBe('Its 2 habits and every week you ticked them are deleted too. This cannot be undone.');
  });
});

describe('effect of a change on the cards', () => {
  const habit = (id: string, extra: Partial<Habit> = {}): Habit => ({
    id, resolution_id: 'r', card_text: id, rhythm_type: 'daily', times_per_week: null, weekdays: [],
    needs_choice: false, choices: [], status: 'active', valid_from: '2026-01-01', position: 0, ...extra,
  });

  it('a paused habit leaves the card, unless its line was touched', () => {
    const habits = [habit('a'), habit('b', { status: 'paused' })];
    const due = new Set(habitsForDay(habits, '2026-12-05').map((h) => h.id));
    expect(due).toEqual(new Set(['a']));
    expect(linesToRemove([line('1', 'a'), line('2', 'b')], due)).toEqual(['2']);
    expect(linesToRemove([line('2', 'b', { done: true })], due)).toEqual([]);
    expect(linesToRemove([line('2', 'b', { choice_text: 'Padel' })], due)).toEqual([]);
  });

  it('a habit moved to set days leaves the days it is no longer on', () => {
    // Saturday 5 December 2026 (ISO 6); the habit is now Mon–Fri.
    const due = new Set(habitsForDay([habit('a', { rhythm_type: 'set_days', weekdays: [1, 2, 3, 4, 5] })], '2026-12-05').map((h) => h.id));
    expect(linesToRemove([line('1', 'a')], due)).toEqual(['1']);
  });

  it('a new habit starts from its valid_from day (tomorrow)', () => {
    const h = habit('n', { valid_from: '2026-12-06' });
    expect(habitsForDay([h], '2026-12-05')).toHaveLength(0);
    expect(habitsForDay([h], '2026-12-06')).toHaveLength(1);
  });
});

describe('placeNewHabitLines', () => {
  it('puts a resumed habit back in its set order among the habit lines', () => {
    const kept = [
      { id: 'hl', habitPosition: undefined },
      { id: 'eat', habitPosition: 2 },
      { id: 'read', habitPosition: 3 },
      { id: 'task', habitPosition: undefined },
    ];
    const out = placeNewHabitLines(kept, [{ id: 'sport', habitPosition: 1 }, { id: 'workout', habitPosition: 0 }]);
    expect(out.map((t) => t.id)).toEqual(['hl', 'workout', 'sport', 'eat', 'read', 'task']);
  });
  it('goes after the last habit line when it comes last', () => {
    const out = placeNewHabitLines([{ id: 'a', habitPosition: 0 }, { id: 't' }], [{ id: 'z', habitPosition: 9 }]);
    expect(out.map((t) => t.id)).toEqual(['a', 'z', 't']);
  });
});
