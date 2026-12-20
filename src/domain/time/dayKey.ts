/**
 * Logical days.
 *
 * Every timestamped record stores:
 *   - `atUtcMs`      the instant, as UTC epoch milliseconds
 *   - `tzOffsetMin`  the device's UTC offset AT THAT INSTANT, in minutes east of UTC
 *                    (Stockholm winter = +60, summer = +120, New York winter = −300)
 *   - `dayKey`       'YYYY-MM-DD', the user's logical day after applying the day boundary
 *
 * Because the offset is captured per instant, computing the day key is plain arithmetic
 * and is correct across DST changes without any time-zone database.
 */

/** 'YYYY-MM-DD' — a calendar date with no time zone attached. */
export type DayKey = string & { readonly __brand: 'DayKey' };

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const MINUTES_PER_DAY = 24 * 60;

/** Default: anything eaten before 04:00 counts toward the previous day. */
export const DEFAULT_DAY_BOUNDARY_MIN = 4 * 60;

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

export function isDayKey(value: string): value is DayKey {
  const match = DAY_KEY_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function parseDayKey(value: string): DayKey {
  if (!isDayKey(value)) throw new RangeError(`Invalid day key: ${value}`);
  return value;
}

/** Calendar date of a UTC instant, read in UTC. */
export function dayKeyFromUtcDate(utcMs: number): DayKey {
  if (!Number.isFinite(utcMs)) throw new RangeError(`Invalid timestamp: ${utcMs}`);
  const d = new Date(utcMs);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}` as DayKey;
}

/** Midnight UTC of the calendar date. Only for calendar arithmetic, never as a real instant. */
export function dayKeyToUtcMs(key: DayKey): number {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

export function assertDayBoundary(dayBoundaryMin: number): void {
  if (
    !Number.isInteger(dayBoundaryMin) ||
    dayBoundaryMin < 0 ||
    dayBoundaryMin >= MINUTES_PER_DAY
  ) {
    throw new RangeError(`Day boundary must be an integer in [0, 1440): ${dayBoundaryMin}`);
  }
}

/**
 * The logical day an instant belongs to.
 * Example (boundary 04:00): Tuesday 01:30 local → Monday.
 */
export function dayKeyFor(
  atUtcMs: number,
  tzOffsetMin: number,
  dayBoundaryMin: number = DEFAULT_DAY_BOUNDARY_MIN,
): DayKey {
  assertDayBoundary(dayBoundaryMin);
  if (!Number.isFinite(tzOffsetMin)) throw new RangeError(`Invalid offset: ${tzOffsetMin}`);
  return dayKeyFromUtcDate(atUtcMs + (tzOffsetMin - dayBoundaryMin) * MINUTE_MS);
}

export function addDays(key: DayKey, days: number): DayKey {
  if (!Number.isInteger(days)) throw new RangeError(`days must be an integer: ${days}`);
  return dayKeyFromUtcDate(dayKeyToUtcMs(key) + days * DAY_MS);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: DayKey, to: DayKey): number {
  return Math.round((dayKeyToUtcMs(to) - dayKeyToUtcMs(from)) / DAY_MS);
}

export function compareDayKeys(a: DayKey, b: DayKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isoWeekday(key: DayKey): IsoWeekday {
  const jsDay = new Date(dayKeyToUtcMs(key)).getUTCDay(); // 0 = Sunday
  return (jsDay === 0 ? 7 : jsDay) as IsoWeekday;
}

/** First day of the week containing `key`, for a week that starts on `weekStartsOn`. */
export function weekStartOf(key: DayKey, weekStartsOn: IsoWeekday = 1): DayKey {
  const back = (isoWeekday(key) - weekStartsOn + 7) % 7;
  return addDays(key, -back);
}

/** Inclusive list of days. Empty when `to` is before `from`. */
export function dayKeyRange(from: DayKey, to: DayKey): DayKey[] {
  const n = diffDays(from, to);
  const out: DayKey[] = [];
  for (let i = 0; i <= n; i++) out.push(addDays(from, i));
  return out;
}

/**
 * Age in whole years on a given day, from a birth year only.
 * We store birth YEAR (not date), so this can be up to one year high early in the year.
 * Effect on Mifflin–St Jeor BMR: at most 5 kcal/day.
 */
export function ageFromBirthYear(birthYear: number, today: DayKey): number {
  const year = Number(today.slice(0, 4));
  return year - birthYear;
}
