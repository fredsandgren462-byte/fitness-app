import { diffDays, type DayKey } from '../time/dayKey';

/**
 * A lift has stalled when its best e1RM has not gone up in at least 3 sessions spread over at
 * least 3 weeks. A break of more than 2 weeks restarts the count (strength comes back after a
 * layoff; that is not a plateau).
 */
export const STALL_MIN_SESSIONS = 3;
export const STALL_MIN_DAYS = 21;
export const STALL_RESET_GAP_DAYS = 14;

/**
 * Suggested fix: first one lighter session (deload), then, if the stall continues, a variation of
 * the lift for a few weeks. Deloading is common practice in strength and physique sports (Bell L,
 * Strafford BW, Coleman M, Androulakis Korakakis P, Nolan D. Integrating deloading into strength
 * and physique sports training programmes: an international Delphi consensus approach. Sports Med
 * Open. 2023;9:87); about 10 % lighter for the same reps is a conservative, practical choice.
 */
export const DELOAD_FACTOR = 0.9;
/** A session this far below the best counts as a deload that was already taken. */
export const DELOAD_DETECT_FACTOR = 0.92;

export interface StallPoint {
  dayKey: DayKey;
  e1rmKg: number;
}

export interface Stall {
  bestKg: number;
  bestDay: DayKey;
  sessionsSince: number;
  daysSince: number;
  suggestion: 'deload' | 'variation';
}

/** `points`: one per session with an e1RM, oldest first. */
export function detectStall(points: readonly StallPoint[]): Stall | null {
  // Only the run of sessions since the last long break.
  let start = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1] as StallPoint;
    const cur = points[i] as StallPoint;
    if (diffDays(prev.dayKey, cur.dayKey) > STALL_RESET_GAP_DAYS) start = i;
  }
  const run = points.slice(start);
  if (run.length === 0) return null;

  let bestIndex = 0;
  for (let i = 1; i < run.length; i++) {
    if ((run[i] as StallPoint).e1rmKg > (run[bestIndex] as StallPoint).e1rmKg) bestIndex = i;
  }
  const best = run[bestIndex] as StallPoint;
  const last = run[run.length - 1] as StallPoint;
  const since = run.slice(bestIndex + 1);
  const daysSince = diffDays(best.dayKey, last.dayKey);
  if (since.length < STALL_MIN_SESSIONS || daysSince < STALL_MIN_DAYS) return null;

  const deloaded = since.some((p) => p.e1rmKg <= best.e1rmKg * DELOAD_DETECT_FACTOR);
  return {
    bestKg: best.e1rmKg,
    bestDay: best.dayKey,
    sessionsSince: since.length,
    daysSince,
    suggestion: deloaded ? 'variation' : 'deload',
  };
}

/** The deload weight: 10 % off, rounded down to a loadable step. */
export function deloadLoadKg(topLoadKg: number, stepKg: number): number {
  const raw = topLoadKg * DELOAD_FACTOR;
  if (!(stepKg > 0)) return raw;
  return Math.floor(raw / stepKg + 1e-9) * stepKg;
}
