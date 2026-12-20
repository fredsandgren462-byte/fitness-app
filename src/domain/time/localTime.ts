import { DAY_MS, MINUTE_MS } from './dayKey';

/**
 * Returns the UTC offset (minutes east of UTC) that applies at a UTC instant.
 * On the phone this comes from the device's own time-zone rules; in tests it is a fixed rule set
 * or Node's Intl data. Domain code never reads the process time zone itself.
 */
export type OffsetResolver = (utcMs: number) => number;

/** A wall-clock time as the user sees it. month is 1–12. */
export interface LocalDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/**
 * - `exact`: the wall time exists once.
 * - `gap_shifted_forward`: the wall time does not exist (clocks jumped forward); we use the same
 *   number of minutes after the jump, e.g. 02:30 → 03:30 on a spring-forward night.
 * - `ambiguous_earliest`: the wall time happens twice (clocks went back); we pick the first one.
 */
export type LocalTimeResolution = 'exact' | 'gap_shifted_forward' | 'ambiguous_earliest';

export interface ResolvedLocalTime {
  utcMs: number;
  offsetMin: number;
  resolution: LocalTimeResolution;
}

export function fixedOffsetResolver(offsetMin: number): OffsetResolver {
  return () => offsetMin;
}

function assertLocal(local: LocalDateTime): void {
  const { year, month, day, hour, minute } = local;
  const ints = [year, month, day, hour, minute];
  if (!ints.every(Number.isInteger)) throw new RangeError('Local time fields must be integers');
  if (month < 1 || month > 12) throw new RangeError(`Invalid month: ${month}`);
  if (hour < 0 || hour > 23) throw new RangeError(`Invalid hour: ${hour}`);
  if (minute < 0 || minute > 59) throw new RangeError(`Invalid minute: ${minute}`);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    throw new RangeError(`Invalid date: ${year}-${month}-${day}`);
  }
}

/** Convert a wall-clock time to a UTC instant, handling DST gaps and overlaps explicitly. */
export function resolveLocalTime(
  local: LocalDateTime,
  offsetAt: OffsetResolver,
): ResolvedLocalTime {
  assertLocal(local);
  // The wall time read as if it were UTC.
  const naive = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  // Offsets in force a day before and a day after cover any single transition.
  const before = offsetAt(naive - DAY_MS);
  const after = offsetAt(naive + DAY_MS);

  const candidates = [...new Set([before, after])]
    .map((offsetMin) => ({ offsetMin, utcMs: naive - offsetMin * MINUTE_MS }))
    .filter((c) => offsetAt(c.utcMs) === c.offsetMin)
    .sort((a, b) => a.utcMs - b.utcMs);

  const first = candidates[0];
  if (first) {
    return {
      utcMs: first.utcMs,
      offsetMin: first.offsetMin,
      resolution: candidates.length > 1 ? 'ambiguous_earliest' : 'exact',
    };
  }

  // Gap: interpret with the pre-transition offset, which lands after the jump.
  const utcMs = naive - before * MINUTE_MS;
  return { utcMs, offsetMin: offsetAt(utcMs), resolution: 'gap_shifted_forward' };
}

/** The wall-clock time of an instant at a given offset. */
export function toLocalDateTime(utcMs: number, offsetMin: number): LocalDateTime {
  const d = new Date(utcMs + offsetMin * MINUTE_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

/** Minutes after local midnight for an instant, 0–1439. */
export function minutesOfDay(utcMs: number, offsetMin: number): number {
  const local = toLocalDateTime(utcMs, offsetMin);
  return local.hour * 60 + local.minute;
}
