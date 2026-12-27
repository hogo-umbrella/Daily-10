import { addDays, isoWeekday, weekStart } from '../dates';
import {
  choiceLineText,
  choiceOptionLabel,
  formatTimeInput,
  tidyChoiceTime,
  habitsForDay,
  isHabitDue,
  usualTimes,
} from '../habits';
import type { HabitScheduleInput } from '../habits';

const base: HabitScheduleInput = {
  rhythm_type: 'daily',
  times_per_week: null,
  weekdays: [],
  status: 'active',
  valid_from: '2027-01-01',
};

describe('isHabitDue', () => {
  it('daily habits are on every card', () => {
    for (let i = 0; i < 14; i++) expect(isHabitDue(base, addDays('2027-03-15', i))).toBe(true);
  });

  it('set days: only on those weekdays', () => {
    const h = { ...base, rhythm_type: 'set_days' as const, weekdays: [1, 3, 5] }; // Mon, Wed, Fri
    expect(isHabitDue(h, '2027-03-15')).toBe(true); // Monday
    expect(isHabitDue(h, '2027-03-16')).toBe(false); // Tuesday
    expect(isHabitDue(h, '2027-03-17')).toBe(true); // Wednesday
    expect(isHabitDue(h, '2027-03-20')).toBe(false); // Saturday
    expect(isHabitDue(h, '2027-03-21')).toBe(false); // Sunday
  });

  it('times a week: on the card until the week count is reached', () => {
    const h = { ...base, rhythm_type: 'times_per_week' as const, times_per_week: 3 };
    expect(isHabitDue(h, '2027-03-16', 0)).toBe(true);
    expect(isHabitDue(h, '2027-03-16', 2)).toBe(true);
    expect(isHabitDue(h, '2027-03-16', 3)).toBe(false);
    expect(isHabitDue(h, '2027-03-16', 4)).toBe(false);
  });

  it('paused habits and days before valid_from are not due', () => {
    expect(isHabitDue({ ...base, status: 'paused' }, '2027-03-16')).toBe(false);
    expect(isHabitDue(base, '2026-12-31')).toBe(false);
    expect(isHabitDue(base, '2027-01-01')).toBe(true);
  });
});

describe('habitsForDay', () => {
  it('keeps the set order and leaves out habits that are not due', () => {
    const habits = [
      { ...base, id: 'read', position: 3 },
      { ...base, id: 'workout', position: 0 },
      { ...base, id: 'sport', position: 1, rhythm_type: 'times_per_week' as const, times_per_week: 3 },
      { ...base, id: 'gym', position: 2, rhythm_type: 'set_days' as const, weekdays: [6] },
    ];
    const ids = habitsForDay(habits, '2027-03-16', (id) => (id === 'sport' ? 1 : 0)).map((h) => h.id);
    expect(ids).toEqual(['workout', 'sport', 'read']);
    const reached = habitsForDay(habits, '2027-03-16', (id) => (id === 'sport' ? 3 : 0)).map((h) => h.id);
    expect(reached).toEqual(['workout', 'read']);
  });
});

describe('weeks', () => {
  it('weeks run Monday to Sunday', () => {
    expect(weekStart('2027-03-16')).toBe('2027-03-15');
    expect(weekStart('2027-03-21')).toBe('2027-03-15'); // Sunday
    expect(weekStart('2027-03-22')).toBe('2027-03-22');
    expect(isoWeekday('2027-03-21')).toBe(7);
  });
});

describe('choices', () => {
  it('formats the line text and the option label', () => {
    expect(choiceLineText('Padel', '18:00')).toBe('Padel 18:00');
    expect(choiceLineText('Walk', '')).toBe('Walk');
    expect(choiceOptionLabel('Padel', '18:00')).toBe('Padel, 18:00');
    expect(choiceOptionLabel('Walk')).toBe('Walk');
  });

  it('usual times: from the choices first, three at most', () => {
    expect(usualTimes([{ time: '18:00' }, { time: null }])).toEqual(['18:00', '19:30', '20:00']);
    expect(usualTimes([{ time: '07:00' }])).toEqual(['07:00', '18:00', '19:30']);
  });

  it('usual times: minutes for a habit without clock times', () => {
    expect(usualTimes([{ time: null }, {}])).toEqual(['30 min', '45 min', '60 min']);
  });

  it('a typed time: minutes or a clock time, never a stray colon', () => {
    const cases: [string, string][] = [
      ['60', '60 min'], ['5', '5 min'], ['120', '120 min'], ['60:', '60 min'], ['60 min', '60 min'],
      ['18:30', '18:30'], ['1830', '18:30'], ['9:00', '9:00'], ['18.30', '18:30'],
      ['1 hour', '1 hour'], ['2575', '2575'], ['0', ''], ['  ', ''],
    ];
    for (const [typed, shown] of cases) {
      expect(tidyChoiceTime(typed)).toBe(shown);
      expect(tidyChoiceTime(shown)).toBe(shown);
    }
  });

  it('formats a time typed on a number pad', () => {
    expect(formatTimeInput('1')).toBe('1');
    expect(formatTimeInput('18', '1')).toBe('18:');
    expect(formatTimeInput('18:3', '18:')).toBe('18:3');
    expect(formatTimeInput('18:30', '18:3')).toBe('18:30');
    expect(formatTimeInput('18:301', '18:30')).toBe('18:30');
    expect(formatTimeInput('18', '18:')).toBe('1');
  });
});
