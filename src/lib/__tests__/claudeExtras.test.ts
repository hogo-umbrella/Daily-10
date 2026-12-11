// Claude adds birthdays and good-to-knows (11 Dec 2026): the age, the Year field, yearly notes
// a year ahead, and applying server rows for birthdays and notes.
import { isVisibleOn, shiftYears } from '../goodToKnow';
import { ageOn, birthdayBoxText, checkBirthYear, yearInput } from '../reminders';
import { outgoingChange, planApplySimple, type BirthdaySyncRow } from '../sync';

describe('birthday age', () => {
  it('is worked out for the year of the day, never stored', () => {
    expect(ageOn(1986, '2027-03-16')).toBe(41);
    expect(ageOn(1986, '2028-03-16')).toBe(42);
    expect(ageOn(null, '2027-03-16')).toBeNull();
    expect(ageOn(2030, '2027-03-16')).toBeNull();
  });
  it('box text with and without a year', () => {
    expect(birthdayBoxText('Lotte', 41)).toBe('Lotte turns 41 today');
    expect(birthdayBoxText('Lotte', null)).toBe('Lotte’s birthday today');
    expect(birthdayBoxText('Baby', 0)).toBe('Baby’s birthday today');
  });
  it('Year field: optional, 1900 up to this year, 29 February only in a leap year', () => {
    expect(yearInput('19a86x5')).toBe('1986');
    expect(checkBirthYear('', 16, 3, '2026-12-11')).toBeNull();
    expect(checkBirthYear('1986', 16, 3, '2026-12-11')).toBe(1986);
    expect(typeof checkBirthYear('1850', 16, 3, '2026-12-11')).toBe('string');
    expect(typeof checkBirthYear('2027', 16, 3, '2026-12-11')).toBe('string');
    expect(checkBirthYear('1988', 29, 2, '2026-12-11')).toBe(1988);
    expect(checkBirthYear('1987', 29, 2, '2026-12-11')).toBe('1987 had no 29 February.');
  });
});

describe('yearly good-to-know a year ahead', () => {
  const n = { fromDate: '2026-12-20', untilDate: '2026-12-20', hiddenOn: null };
  it('a one-time note shows only on its day', () => {
    expect(isVisibleOn({ ...n, repeatsYearly: false }, '2026-12-20')).toBe(true);
    expect(isVisibleOn({ ...n, repeatsYearly: false }, '2027-12-20')).toBe(false);
  });
  it('a yearly note shows on the same day next year and after, also across the new year', () => {
    expect(isVisibleOn({ ...n, repeatsYearly: true }, '2027-12-20')).toBe(true);
    expect(isVisibleOn({ ...n, repeatsYearly: true }, '2028-12-20')).toBe(true);
    expect(isVisibleOn({ ...n, repeatsYearly: true }, '2027-12-21')).toBe(false);
    const span = { fromDate: '2026-12-28', untilDate: '2027-01-03', hiddenOn: null, repeatsYearly: true };
    expect(isVisibleOn(span, '2028-01-02')).toBe(true);
    expect(shiftYears('2028-02-29', 1)).toBe('2029-02-28');
  });
  it('hidden for a day stays hidden that day', () => {
    expect(isVisibleOn({ ...n, repeatsYearly: true, hiddenOn: '2027-12-20' }, '2027-12-20')).toBe(false);
  });
});

describe('applying birthdays and notes from the server', () => {
  const b = (over: Partial<BirthdaySyncRow> = {}): BirthdaySyncRow => ({
    id: 'b1', created_at: 'c', updated_at: '2026-12-11T10:00:00Z', name: 'Lotte', day: 16, month: 3,
    birth_year: 1986, deleted_at: null, source: 'claude', ...over,
  });
  const local = (have: Record<string, string>, pending: string[] = []) => ({
    updatedAt: (id: string) => have[id],
    pending: new Set(pending),
  });
  it('adds new ones, updates older ones, removes deleted ones, leaves waiting changes alone', () => {
    expect(planApplySimple([b()], local({}))).toEqual([{ kind: 'insert', row: b() }]);
    expect(planApplySimple([b({ deleted_at: 'x' })], local({}))).toEqual([]);
    expect(planApplySimple([b()], local({ b1: '2026-12-11T09:00:00Z' }))[0].kind).toBe('update');
    expect(planApplySimple([b()], local({ b1: '2026-12-11T11:00:00Z' }))).toEqual([]);
    expect(planApplySimple([b({ deleted_at: 'x' })], local({ b1: '2026-12-11T09:00:00Z' }))).toEqual([{ kind: 'delete', id: 'b1' }]);
    expect(planApplySimple([b()], local({ b1: '2026-12-11T09:00:00Z' }, ['b1']))).toEqual([]);
  });
  it('outgoing changes name their table; the phone never sends its source', () => {
    expect(outgoingChange('birthday', 'b1', null, 'now')).toEqual({ table: 'birthday', id: 'b1', updated_at: 'now', gone: true });
    expect(outgoingChange('birthday', 'b1', { id: 'b1', name: 'Lotte', source: 'claude' }, 'now')).toEqual({
      id: 'b1', name: 'Lotte', table: 'birthday', deleted_at: null,
    });
    expect(outgoingChange('task', 't1', { id: 't1', text: 'x' }, 'now')).toEqual({ id: 't1', text: 'x', table: 'task' });
  });
});
