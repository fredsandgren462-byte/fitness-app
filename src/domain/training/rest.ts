/** Rest timer maths. The timer is a start timestamp + duration, so it survives the app closing. */

export interface RestTimer {
  startedAtMs: number;
  durationS: number;
}

export function restEndsAtMs(timer: RestTimer): number {
  return timer.startedAtMs + timer.durationS * 1000;
}

/** Whole seconds left (rounded up, so "0:01" shows until the very end); 0 when done. */
export function restRemainingS(timer: RestTimer, nowMs: number): number {
  return Math.max(0, Math.ceil((restEndsAtMs(timer) - nowMs) / 1000));
}

/** Add or remove time; never below what has already elapsed (ends now at the earliest). */
export function adjustRest(timer: RestTimer, deltaS: number, nowMs: number): RestTimer {
  const elapsedS = Math.max(0, Math.ceil((nowMs - timer.startedAtMs) / 1000));
  return { ...timer, durationS: Math.max(elapsedS, timer.durationS + deltaS) };
}

/** "1:30", "12:05", "1:02:03". Durations in seconds, always non-negative. */
export function formatClock(totalS: number): string {
  const s = Math.max(0, Math.round(totalS));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
