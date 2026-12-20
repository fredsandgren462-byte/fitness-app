import { PROFILE_LIMITS, type ActivityLevel, type Sex } from '../profile/types';
import { ACTIVITY_FACTORS } from './constants';

export interface BmrInput {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  ageYears: number;
}

/**
 * Sex constant in Mifflin–St Jeor (Mifflin MD, St Jeor ST et al., Am J Clin Nutr 1990).
 * The equation was fitted on men and women only; for "unspecified" we use the midpoint (−78),
 * which is labelled in the app as an approximation.
 */
const SEX_CONSTANT: Record<Sex, number> = { male: 5, female: -161, unspecified: -78 };

function assertInRange(name: string, value: number, min: number, max: number): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be within [${min}, ${max}]: ${value}`);
  }
}

/** Basal metabolic rate, kcal/day. */
export function bmrMifflinStJeor({ sex, weightKg, heightCm, ageYears }: BmrInput): number {
  const L = PROFILE_LIMITS;
  assertInRange('weightKg', weightKg, L.weightKg.min, L.weightKg.max);
  assertInRange('heightCm', heightCm, L.heightCm.min, L.heightCm.max);
  assertInRange('ageYears', ageYears, L.ageYears.min, L.ageYears.max);
  return 10 * weightKg + 6.25 * heightCm - 5 * ageYears + SEX_CONSTANT[sex];
}

/** Total daily energy expenditure from the formula, kcal/day. */
export function tdeeFromActivity(bmrKcal: number, activity: ActivityLevel): number {
  return bmrKcal * ACTIVITY_FACTORS[activity];
}
