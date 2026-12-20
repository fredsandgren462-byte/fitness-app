import { lordHowe, newYork, stockholm } from '../../../test/timezones';
import { fixedOffsetResolver, minutesOfDay, resolveLocalTime, toLocalDateTime } from './localTime';

const iso = (ms: number) => new Date(ms).toISOString();

describe('resolveLocalTime', () => {
  it('resolves an ordinary time exactly', () => {
    const r = resolveLocalTime({ year: 2026, month: 1, day: 12, hour: 23, minute: 30 }, stockholm);
    expect(iso(r.utcMs)).toBe('2026-01-12T22:30:00.000Z');
    expect(r).toMatchObject({ offsetMin: 60, resolution: 'exact' });
  });

  it('uses summer time in summer', () => {
    const r = resolveLocalTime({ year: 2026, month: 7, day: 1, hour: 7, minute: 0 }, stockholm);
    expect(iso(r.utcMs)).toBe('2026-07-01T05:00:00.000Z');
    expect(r.offsetMin).toBe(120);
  });

  it('shifts a non-existent spring-forward time forward (Stockholm 02:30 → 03:30)', () => {
    const r = resolveLocalTime({ year: 2026, month: 3, day: 29, hour: 2, minute: 30 }, stockholm);
    expect(r.resolution).toBe('gap_shifted_forward');
    expect(iso(r.utcMs)).toBe('2026-03-29T01:30:00.000Z');
    expect(toLocalDateTime(r.utcMs, r.offsetMin)).toMatchObject({ hour: 3, minute: 30 });
  });

  it('picks the earlier instant for an ambiguous fall-back time (Stockholm 02:30)', () => {
    const r = resolveLocalTime({ year: 2026, month: 10, day: 25, hour: 2, minute: 30 }, stockholm);
    expect(r.resolution).toBe('ambiguous_earliest');
    expect(iso(r.utcMs)).toBe('2026-10-25T00:30:00.000Z');
    expect(r.offsetMin).toBe(120);
  });

  it('handles US DST (New York 2026-03-08 02:30 does not exist)', () => {
    const r = resolveLocalTime({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, newYork);
    expect(r.resolution).toBe('gap_shifted_forward');
    expect(toLocalDateTime(r.utcMs, r.offsetMin)).toMatchObject({ hour: 3, minute: 30 });
  });

  it('handles 30-minute DST shifts (Lord Howe Island)', () => {
    // Lord Howe moves from +10:30 to +11:00 at 02:00 on the first Sunday of October.
    const r = resolveLocalTime({ year: 2026, month: 10, day: 4, hour: 2, minute: 15 }, lordHowe);
    expect(r.resolution).toBe('gap_shifted_forward');
    expect(toLocalDateTime(r.utcMs, r.offsetMin)).toMatchObject({ hour: 2, minute: 45 });
  });

  it('works with a fixed offset', () => {
    const r = resolveLocalTime(
      { year: 2026, month: 6, day: 1, hour: 0, minute: 0 },
      fixedOffsetResolver(-300),
    );
    expect(iso(r.utcMs)).toBe('2026-06-01T05:00:00.000Z');
    expect(r.resolution).toBe('exact');
  });

  it.each([
    { year: 2026, month: 2, day: 30, hour: 0, minute: 0 },
    { year: 2026, month: 13, day: 1, hour: 0, minute: 0 },
    { year: 2026, month: 1, day: 1, hour: 24, minute: 0 },
    { year: 2026, month: 1, day: 1, hour: 0, minute: 60 },
    { year: 2026, month: 1, day: 1, hour: 1.5, minute: 0 },
  ])('rejects invalid input %o', (local) => {
    expect(() => resolveLocalTime(local, stockholm)).toThrow(RangeError);
  });
});

describe('toLocalDateTime / minutesOfDay', () => {
  it('round-trips with resolveLocalTime', () => {
    const local = { year: 2026, month: 11, day: 3, hour: 6, minute: 45 };
    const r = resolveLocalTime(local, stockholm);
    expect(toLocalDateTime(r.utcMs, r.offsetMin)).toEqual(local);
  });
  it('gives minutes after local midnight', () => {
    expect(minutesOfDay(Date.parse('2026-01-12T22:30:00Z'), 60)).toBe(23 * 60 + 30);
    expect(minutesOfDay(Date.parse('2026-01-12T23:30:00Z'), 60)).toBe(30);
  });
});
