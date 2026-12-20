import { stockholm } from '../../../test/timezones';
import {
  addDays,
  ageFromBirthYear,
  compareDayKeys,
  dayKeyFor,
  dayKeyFromUtcDate,
  dayKeyRange,
  diffDays,
  isDayKey,
  isoWeekday,
  parseDayKey,
  weekStartOf,
  type DayKey,
} from './dayKey';

const k = (s: string) => parseDayKey(s);
const utc = (iso: string) => Date.parse(iso);

describe('isDayKey / parseDayKey', () => {
  it.each(['2026-01-01', '2024-02-29', '1999-12-31'])('accepts %s', (s) => {
    expect(isDayKey(s)).toBe(true);
  });
  it.each([
    '2026-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-1-1',
    '',
    '2026-01-01T00:00',
    'abcd-ef-gh',
  ])('rejects %s', (s) => {
    expect(isDayKey(s)).toBe(false);
    expect(() => parseDayKey(s)).toThrow(RangeError);
  });
});

describe('dayKeyFor with the default 04:00 boundary', () => {
  // Stockholm in winter is UTC+1 (offset +60).
  it('counts 03:59 local as the previous day', () => {
    expect(dayKeyFor(utc('2026-01-13T02:59:00Z'), 60)).toBe('2026-01-12');
  });
  it('counts 04:00 local as the same day', () => {
    expect(dayKeyFor(utc('2026-01-13T03:00:00Z'), 60)).toBe('2026-01-13');
  });
  it('counts 23:59 local as the same day', () => {
    expect(dayKeyFor(utc('2026-01-13T22:59:00Z'), 60)).toBe('2026-01-13');
  });
  it('handles negative offsets (New York, UTC−5)', () => {
    // 2026-01-13 01:00 local = 06:00Z → still the 12th (before 04:00)
    expect(dayKeyFor(utc('2026-01-13T06:00:00Z'), -300)).toBe('2026-01-12');
    expect(dayKeyFor(utc('2026-01-13T09:00:00Z'), -300)).toBe('2026-01-13');
  });
  it('supports a midnight boundary', () => {
    expect(dayKeyFor(utc('2026-01-12T23:30:00Z'), 60, 0)).toBe('2026-01-13');
  });
  it('rejects invalid boundaries and offsets', () => {
    expect(() => dayKeyFor(0, 0, -1)).toThrow(RangeError);
    expect(() => dayKeyFor(0, 0, 1440)).toThrow(RangeError);
    expect(() => dayKeyFor(0, 0, 1.5)).toThrow(RangeError);
    expect(() => dayKeyFor(0, Number.NaN)).toThrow(RangeError);
    expect(() => dayKeyFor(Number.NaN, 0)).toThrow(RangeError);
  });
});

describe('dayKeyFor across DST (Europe/Stockholm)', () => {
  it('spring forward 2026-03-29: 03:30 CEST still belongs to the 28th', () => {
    const at = utc('2026-03-29T01:30:00Z'); // 03:30 local, after the 02:00→03:00 jump
    expect(stockholm(at)).toBe(120);
    expect(dayKeyFor(at, stockholm(at))).toBe('2026-03-28');
  });
  it('spring forward: 04:00 CEST starts the 29th', () => {
    const at = utc('2026-03-29T02:00:00Z');
    expect(dayKeyFor(at, stockholm(at))).toBe('2026-03-29');
  });
  it('fall back 2026-10-25: both 02:30s belong to the 24th, 04:00 CET starts the 25th', () => {
    const first = utc('2026-10-25T00:30:00Z'); // 02:30 CEST
    const second = utc('2026-10-25T01:30:00Z'); // 02:30 CET
    expect(stockholm(first)).toBe(120);
    expect(stockholm(second)).toBe(60);
    expect(dayKeyFor(first, stockholm(first))).toBe('2026-10-24');
    expect(dayKeyFor(second, stockholm(second))).toBe('2026-10-24');
    const four = utc('2026-10-25T03:00:00Z');
    expect(dayKeyFor(four, stockholm(four))).toBe('2026-10-25');
  });
});

describe('calendar arithmetic', () => {
  it('addDays crosses months, years and leap days', () => {
    expect(addDays(k('2026-01-31'), 1)).toBe('2026-02-01');
    expect(addDays(k('2026-12-31'), 1)).toBe('2027-01-01');
    expect(addDays(k('2024-02-28'), 1)).toBe('2024-02-29');
    expect(addDays(k('2026-03-01'), -1)).toBe('2026-02-28');
    expect(addDays(k('2026-03-29'), 1)).toBe('2026-03-30'); // DST date is irrelevant to calendar math
    expect(() => addDays(k('2026-01-01'), 0.5)).toThrow(RangeError);
  });
  it('diffDays is signed and exact', () => {
    expect(diffDays(k('2026-01-01'), k('2026-12-31'))).toBe(364);
    expect(diffDays(k('2026-12-31'), k('2026-01-01'))).toBe(-364);
    expect(diffDays(k('2026-03-28'), k('2026-03-30'))).toBe(2);
  });
  it('isoWeekday: Monday = 1, Sunday = 7', () => {
    expect(isoWeekday(k('2026-12-21'))).toBe(1);
    expect(isoWeekday(k('2026-12-20'))).toBe(7);
  });
  it('weekStartOf supports Monday and Sunday weeks', () => {
    expect(weekStartOf(k('2026-12-20'))).toBe('2026-12-14');
    expect(weekStartOf(k('2026-12-21'))).toBe('2026-12-21');
    expect(weekStartOf(k('2026-12-20'), 7)).toBe('2026-12-20');
    expect(weekStartOf(k('2026-12-23'), 7)).toBe('2026-12-20');
  });
  it('dayKeyRange is inclusive and empty when reversed', () => {
    expect(dayKeyRange(k('2026-02-27'), k('2026-03-01'))).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
    ]);
    expect(dayKeyRange(k('2026-03-01'), k('2026-02-27'))).toEqual([]);
    expect(dayKeyRange(k('2026-03-01'), k('2026-03-01'))).toEqual(['2026-03-01']);
  });
  it('compareDayKeys orders chronologically', () => {
    const keys: DayKey[] = [k('2026-03-01'), k('2025-12-31'), k('2026-01-15')];
    expect([...keys].sort(compareDayKeys)).toEqual(['2025-12-31', '2026-01-15', '2026-03-01']);
  });
  it('dayKeyFromUtcDate rejects non-finite input', () => {
    expect(() => dayKeyFromUtcDate(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
  it('ageFromBirthYear uses the calendar year', () => {
    expect(ageFromBirthYear(1996, k('2026-12-20'))).toBe(30);
    expect(ageFromBirthYear(1996, k('2026-01-01'))).toBe(30);
  });
});
