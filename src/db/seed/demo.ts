import { createRng } from '@/domain/random/prng';
import { addDays, dayKeyFor, DAY_MS, MINUTE_MS, type DayKey } from '@/domain/time/dayKey';
import type { Clock } from '@/domain/time/clock';
import type { OffsetResolver } from '@/domain/time/localTime';
import { completeOnboarding, recalculateTargets } from '../repositories/actions';
import { selectSettings } from '../repositories/settings';
import { insertWeight } from '../repositories/weights';
import { seedDemoTraining } from './demoTraining';
import { createChangeBus } from '../bus';
import type { AppDatabase, RepoDeps } from '../types';

export const DEMO_SEED = 20261220;
export const DEMO_DAYS = 90;

/**
 * A made-up person, so demo data never contains anything about the real user.
 * 34-year-old, 182 cm, cutting at −0.5 %/week, lifts 4×/week.
 */
export const DEMO_PROFILE = {
  sex: 'male',
  birthYear: 1992,
  heightCm: 182,
  activityLevel: 'moderate',
  goal: 'lose_fat',
  ratePctPerWeek: -0.5,
  experience: 'intermediate',
  dietTags: [],
} as const;

export interface DemoSeedOptions {
  /** "Now" for the generated history (UTC ms). */
  nowMs: number;
  offsetAt: OffsetResolver;
  timeZone: string;
  seed?: number;
  days?: number;
  /** Routine names in the app's language (the demo person's routines). */
  routineNames?: { upper: string; lower: string };
}

export interface DemoSeedSummary {
  firstDay: DayKey;
  lastDay: DayKey;
  weighIns: number;
  targets: number;
  workouts: number;
}

/**
 * Deterministic 90-day history. Grows with each phase (workouts, food, sleep…).
 * Phase 1: onboarding 90 days ago, daily weigh-ins with realistic noise and gaps, and a target
 * recalculation every 4 weeks as weight drops.
 * Phase 2: an upper/lower split 4×/week following double progression, with a stall and a deload
 * (see demoTraining.ts); records, stats and weekly volume are built at the end.
 */
export function seedDemoData(db: AppDatabase, opts: DemoSeedOptions): DemoSeedSummary {
  const rng = createRng(opts.seed ?? DEMO_SEED);
  const days = opts.days ?? DEMO_DAYS;
  let now = opts.nowMs - days * DAY_MS;
  const clock: Clock = { now: () => now, offsetAt: opts.offsetAt };
  const deps: RepoDeps = { db, clock, newId: () => rng.uuid(), bus: createChangeBus() };

  // Morning weigh-in time on day i: ~07:00 local ± 40 min.
  const morningOf = (dayStartUtc: number) => {
    const offset = opts.offsetAt(dayStartUtc);
    const localMidnightUtc =
      Math.floor((dayStartUtc + offset * MINUTE_MS) / DAY_MS) * DAY_MS - offset * MINUTE_MS;
    return localMidnightUtc + (7 * 60 + rng.int(-40, 40)) * MINUTE_MS;
  };

  now = morningOf(now);
  const startWeight = 86.0;
  completeOnboarding(deps, {
    profile: { ...DEMO_PROFILE, dietTags: [] },
    weightKg: startWeight,
    timeZone: opts.timeZone,
  });
  const firstDay = dayKeyFor(now, opts.offsetAt(now));

  let weighIns = 1;
  let targets = 1;
  const weights = [{ at: now, kg: startWeight }];
  // True weight falls ~0.38 kg/week; scale weight adds water noise and weekend bumps.
  for (let i = 1; i < days; i++) {
    now = morningOf(opts.nowMs - (days - i) * DAY_MS);
    const trueWeight = startWeight - (0.38 / 7) * i;
    const weekday = new Date(now + opts.offsetAt(now) * MINUTE_MS).getUTCDay();
    const weekendBump = weekday === 1 ? 0.35 : 0; // Monday after weekend eating
    if (rng.chance(0.14)) continue; // missed weigh-in
    const scale = Math.round((trueWeight + weekendBump + rng.normal(0, 0.35)) * 10) / 10;
    insertWeight(db, deps, { weightKg: scale });
    weights.push({ at: now, kg: scale });
    weighIns++;
    if (i % 28 === 0) {
      if (recalculateTargets(deps).changed) targets++;
    }
  }

  const settings = selectSettings(db);
  const workouts = seedDemoTraining(db, rng, {
    nowMs: opts.nowMs,
    days,
    offsetAt: opts.offsetAt,
    dayBoundaryMin: settings?.dayBoundaryMin ?? 240,
    weekStartsOn: settings?.weekStartsOn ?? 1,
    weights,
    names: opts.routineNames ?? { upper: 'Upper body', lower: 'Lower body' },
  });

  return { firstDay, lastDay: addDays(firstDay, days - 1), weighIns, targets, workouts };
}
