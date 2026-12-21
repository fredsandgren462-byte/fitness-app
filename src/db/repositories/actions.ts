import { GOAL_DEFAULTS } from '@/domain/energy/constants';
import { computeTargets } from '@/domain/energy/targets';
import { PROFILE_LIMITS, type Profile } from '@/domain/profile/types';
import { ageFromBirthYear, dayKeyFor, type DayKey } from '@/domain/time/dayKey';
import { eq } from 'drizzle-orm';
import { DERIVED_TABLES, rebuildDerived } from '../derived/training';
import { weightEntry, workout } from '../schema';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';
import { selectProfile, upsertProfile, type ProfileRecord } from './profile';
import { ensureSettings, todayKey, updateSettings, type AppSettings } from './settings';
import { insertTargetFromResult, selectTargetFor, type Target } from './targets';
import { insertWeight, selectLatestWeight } from './weights';

export class MissingDataError extends Error {
  constructor(public readonly missing: 'profile' | 'weight') {
    super(`Cannot compute targets without ${missing}`);
    this.name = 'MissingDataError';
  }
}

export class InvalidAgeError extends RangeError {
  constructor(public readonly ageYears: number) {
    super(`Age ${ageYears} is outside the supported range`);
    this.name = 'InvalidAgeError';
  }
}

function assertAge(birthYear: number, today: DayKey): number {
  const age = ageFromBirthYear(birthYear, today);
  const { min, max } = PROFILE_LIMITS.ageYears;
  if (age < min || age > max) throw new InvalidAgeError(age);
  return age;
}

function computeAndInsert(
  tx: AppDatabase,
  deps: RepoDeps,
  p: ProfileRecord,
  s: AppSettings,
  weightKg: number,
  today: DayKey,
): Target {
  const result = computeTargets({
    sex: p.sex,
    ageYears: assertAge(p.birthYear, today),
    heightCm: p.heightCm,
    weightKg,
    activityLevel: p.activityLevel,
    goal: p.goal,
    ratePctPerWeek: p.ratePctPerWeek,
    proteinGPerKg: s.proteinGPerKg,
    fatPct: s.fatPct,
    allowBelowBmr: s.allowBelowBmr,
  });
  return insertTargetFromResult(tx, deps, {
    result,
    source: 'formula',
    effectiveDayKey: today,
    belowBmrOverride: s.allowBelowBmr,
  });
}

export interface OnboardingInput {
  profile: Profile;
  weightKg: number;
  timeZone: string;
}

/** Saves profile, first weigh-in, goal-based protein default and the first target, atomically. */
export function completeOnboarding(
  deps: RepoDeps,
  input: OnboardingInput,
): { profile: ProfileRecord; target: Target } {
  return writeTx(deps, ['profile', 'settings', 'weight_entry', 'target'], (tx) => {
    const s0 = ensureSettings(tx, deps);
    const today = todayKey(deps, s0);
    assertAge(input.profile.birthYear, today);
    const s = updateSettings(tx, deps, {
      proteinGPerKg: GOAL_DEFAULTS[input.profile.goal].proteinGPerKg,
    });
    const p = upsertProfile(tx, deps, { ...input.profile, timeZone: input.timeZone });
    insertWeight(tx, deps, { weightKg: input.weightKg });
    const t = computeAndInsert(tx, deps, p, s, input.weightKg, today);
    return { profile: p, target: t };
  });
}

/**
 * Recomputes the formula target from the current profile, latest weight and settings.
 * Returns the previous target too, so the UI can offer Undo (remove `next`).
 * No new row is written when nothing changed.
 */
export function recalculateTargets(deps: RepoDeps): {
  previous: Target | null;
  next: Target;
  changed: boolean;
} {
  return writeTx(deps, ['target'], (tx) => {
    const s = ensureSettings(tx, deps);
    const today = todayKey(deps, s);
    const p = selectProfile(tx);
    if (!p) throw new MissingDataError('profile');
    const w = selectLatestWeight(tx);
    if (!w) throw new MissingDataError('weight');
    const previous = selectTargetFor(tx, today);
    const candidate = computeTargets({
      sex: p.sex,
      ageYears: assertAge(p.birthYear, today),
      heightCm: p.heightCm,
      weightKg: w.weightKg,
      activityLevel: p.activityLevel,
      goal: p.goal,
      ratePctPerWeek: p.ratePctPerWeek,
      proteinGPerKg: s.proteinGPerKg,
      fatPct: s.fatPct,
      allowBelowBmr: s.allowBelowBmr,
    });
    const same =
      previous !== null &&
      previous.kcal === candidate.kcal &&
      previous.proteinG === candidate.proteinG &&
      previous.fatG === candidate.fatG &&
      previous.carbsG === candidate.carbsG;
    if (same) return { previous, next: previous, changed: false };
    const next = computeAndInsert(tx, deps, p, s, w.weightKg, today);
    return { previous, next, changed: true };
  });
}

/**
 * Changing when a day starts re-derives every stored day key from its UTC instant and offset,
 * so history moves to the right days, then rebuilds the training caches that are keyed by day.
 * Calendar-only dates (target effective days) are unchanged.
 */
export function changeDayBoundary(deps: RepoDeps, dayBoundaryMin: number): { updated: number } {
  return writeTx(deps, ['settings', 'weight_entry', 'workout', ...DERIVED_TABLES], (tx) => {
    const s = updateSettings(tx, deps, { dayBoundaryMin });
    const now = deps.clock.now();
    let updated = 0;
    const weights = tx
      .select({
        id: weightEntry.id,
        at: weightEntry.measuredAt,
        off: weightEntry.tzOffsetMin,
        key: weightEntry.dayKey,
      })
      .from(weightEntry)
      .all();
    for (const r of weights) {
      const key = dayKeyFor(r.at, r.off, dayBoundaryMin);
      if (key !== r.key) {
        tx.update(weightEntry)
          .set({ dayKey: key, updatedAt: now })
          .where(eq(weightEntry.id, r.id))
          .run();
        updated++;
      }
    }
    const workouts = tx
      .select({
        id: workout.id,
        at: workout.startedAt,
        off: workout.tzOffsetMin,
        key: workout.dayKey,
      })
      .from(workout)
      .all();
    for (const r of workouts) {
      const key = dayKeyFor(r.at, r.off, dayBoundaryMin);
      if (key !== r.key) {
        tx.update(workout).set({ dayKey: key, updatedAt: now }).where(eq(workout.id, r.id)).run();
        updated++;
      }
    }
    rebuildDerived(tx, s.weekStartsOn);
    return { updated };
  });
}
