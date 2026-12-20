import type { Clock } from '@/domain/time/clock';

/** Real time and the device's own time-zone rules (DST included). */
export const deviceClock: Clock = {
  now: () => Date.now(),
  // getTimezoneOffset() is minutes WEST of UTC; our convention is minutes EAST.
  offsetAt: (utcMs: number) => 0 - new Date(utcMs).getTimezoneOffset(),
};
