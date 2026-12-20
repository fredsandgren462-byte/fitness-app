import type { OffsetResolver } from './localTime';

/**
 * The only way code outside the platform layer learns the time.
 * On the phone: Date.now() and the device's time-zone rules. In tests: a fake.
 */
export interface Clock {
  now(): number;
  offsetAt: OffsetResolver;
}

export function fixedClock(nowMs: number, offsetMin: number): Clock & { set(ms: number): void } {
  let current = nowMs;
  return {
    now: () => current,
    offsetAt: () => offsetMin,
    set(ms: number) {
      current = ms;
    },
  };
}
