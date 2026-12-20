import { ceilTo, roundTo } from '../units/convert';
import { PROFILE_LIMITS, type ActivityLevel, type Goal, type Sex } from '../profile/types';
import { bmrMifflinStJeor, tdeeFromActivity } from './bmr';
import {
  ACTIVITY_FACTORS,
  FAT_FLOOR_PCT,
  KCAL_PER_G,
  KCAL_PER_KG_BODY_MASS,
  MAX_DEFICIT_PCT_OF_TDEE,
} from './constants';

/** Each step of the calculation, so the UI can explain WHY the numbers are what they are. */
export type TargetReason =
  | {
      code: 'bmr_mifflin';
      bmrKcal: number;
      sex: Sex;
      weightKg: number;
      heightCm: number;
      ageYears: number;
    }
  | { code: 'tdee_activity'; activity: ActivityLevel; factor: number; tdeeKcal: number }
  | { code: 'goal_rate'; goal: Goal; ratePctPerWeek: number; kgPerWeek: number; deltaKcal: number }
  | { code: 'protein_per_kg'; gPerKg: number; weightKg: number; proteinG: number }
  | { code: 'fat_pct'; pct: number; fatG: number }
  | { code: 'carbs_remainder'; carbsG: number };

/** Safety rules that changed or flagged the result. */
export type GuardrailNote =
  | { code: 'deficit_capped'; requestedKcal: number; cappedKcal: number; maxDeficitPct: number }
  | { code: 'bmr_floor'; requestedKcal: number; bmrKcal: number }
  | { code: 'below_bmr_override'; kcal: number; bmrKcal: number }
  | { code: 'fat_reduced_to_floor'; fromPct: number; toPct: number }
  | { code: 'carbs_floored'; overshootKcal: number };

export interface TargetInput {
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  ratePctPerWeek: number;
  proteinGPerKg: number;
  fatPct: number;
  /** Explicit user override: allow an energy target below estimated BMR. */
  allowBelowBmr: boolean;
}

export interface MacroSplit {
  proteinG: number;
  fatG: number;
  carbsG: number;
  notes: GuardrailNote[];
}

export interface TargetResult extends MacroSplit {
  bmrKcal: number;
  tdeeKcal: number;
  /** Energy change implied by the requested rate, before guardrails (negative = deficit). */
  requestedDeltaKcal: number;
  kcal: number;
  reasons: TargetReason[];
}

function assertRange(name: string, value: number, min: number, max: number): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be within [${min}, ${max}]: ${value}`);
  }
}

/** kcal/day change for a weekly rate given as % of body weight. */
export function dailyEnergyDeltaKcal(ratePctPerWeek: number, weightKg: number): number {
  return ((ratePctPerWeek / 100) * weightKg * KCAL_PER_KG_BODY_MASS) / 7;
}

/**
 * Energy guardrails (brief §5):
 * - never a deficit larger than 25% of TDEE
 * - never below estimated BMR unless the user explicitly overrides
 * Result is rounded to 10 kcal, rounding UP whenever a floor applies so the floor is never broken.
 */
export function applyEnergyGuardrails(args: {
  requestedKcal: number;
  tdeeKcal: number;
  bmrKcal: number;
  allowBelowBmr: boolean;
}): { kcal: number; notes: GuardrailNote[] } {
  const { requestedKcal, tdeeKcal, bmrKcal, allowBelowBmr } = args;
  const notes: GuardrailNote[] = [];
  const deficitFloor = tdeeKcal * (1 - MAX_DEFICIT_PCT_OF_TDEE / 100);
  let kcal = requestedKcal;

  if (kcal < deficitFloor) {
    notes.push({
      code: 'deficit_capped',
      requestedKcal: Math.round(requestedKcal),
      cappedKcal: ceilTo(deficitFloor, 10),
      maxDeficitPct: MAX_DEFICIT_PCT_OF_TDEE,
    });
    kcal = deficitFloor;
  }

  let floor = deficitFloor;
  if (kcal < bmrKcal) {
    if (allowBelowBmr) {
      notes.push({
        code: 'below_bmr_override',
        kcal: Math.round(kcal),
        bmrKcal: Math.round(bmrKcal),
      });
    } else {
      notes.push({
        code: 'bmr_floor',
        requestedKcal: Math.round(kcal),
        bmrKcal: Math.round(bmrKcal),
      });
      kcal = bmrKcal;
      floor = Math.max(floor, bmrKcal);
    }
  }

  const rounded = roundTo(kcal, 10);
  return { kcal: rounded < floor ? ceilTo(floor, 10) : rounded, notes };
}

/**
 * Protein from body weight, fat as a share of energy, carbs fill the rest.
 * If protein + fat exceed the energy target, fat drops to its floor, then carbs clamp at 0.
 */
export function splitMacros(kcal: number, proteinG: number, fatPct: number): MacroSplit {
  const notes: GuardrailNote[] = [];
  const fatFor = (pct: number) => Math.round((kcal * pct) / 100 / KCAL_PER_G.fat);
  let fatG = fatFor(fatPct);
  let remaining = kcal - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;

  if (remaining < 0 && fatPct > FAT_FLOOR_PCT) {
    notes.push({ code: 'fat_reduced_to_floor', fromPct: fatPct, toPct: FAT_FLOOR_PCT });
    fatG = fatFor(FAT_FLOOR_PCT);
    remaining = kcal - proteinG * KCAL_PER_G.protein - fatG * KCAL_PER_G.fat;
  }
  if (remaining < 0) {
    notes.push({ code: 'carbs_floored', overshootKcal: Math.round(-remaining) });
    remaining = 0;
  }
  return { proteinG, fatG, carbsG: Math.round(remaining / KCAL_PER_G.carbs), notes };
}

/** Initial (formula-based) daily targets with a full explanation trail. */
export function computeTargets(input: TargetInput): TargetResult {
  const L = PROFILE_LIMITS;
  assertRange('ratePctPerWeek', input.ratePctPerWeek, L.ratePctPerWeek.min, L.ratePctPerWeek.max);
  assertRange('proteinGPerKg', input.proteinGPerKg, L.proteinGPerKg.min, L.proteinGPerKg.max);
  assertRange('fatPct', input.fatPct, L.fatPct.min, L.fatPct.max);

  const { sex, ageYears, heightCm, weightKg, activityLevel, goal, ratePctPerWeek } = input;
  const bmrKcal = bmrMifflinStJeor({ sex, weightKg, heightCm, ageYears });
  const tdeeKcal = tdeeFromActivity(bmrKcal, activityLevel);
  const requestedDeltaKcal = dailyEnergyDeltaKcal(ratePctPerWeek, weightKg);

  const energy = applyEnergyGuardrails({
    requestedKcal: tdeeKcal + requestedDeltaKcal,
    tdeeKcal,
    bmrKcal,
    allowBelowBmr: input.allowBelowBmr,
  });
  const proteinG = Math.round(input.proteinGPerKg * weightKg);
  const macros = splitMacros(energy.kcal, proteinG, input.fatPct);

  const reasons: TargetReason[] = [
    { code: 'bmr_mifflin', bmrKcal: Math.round(bmrKcal), sex, weightKg, heightCm, ageYears },
    {
      code: 'tdee_activity',
      activity: activityLevel,
      factor: ACTIVITY_FACTORS[activityLevel],
      tdeeKcal: Math.round(tdeeKcal),
    },
    {
      code: 'goal_rate',
      goal,
      ratePctPerWeek,
      kgPerWeek: roundTo((ratePctPerWeek / 100) * weightKg, 0.01),
      deltaKcal: Math.round(requestedDeltaKcal),
    },
    { code: 'protein_per_kg', gPerKg: input.proteinGPerKg, weightKg, proteinG },
    { code: 'fat_pct', pct: input.fatPct, fatG: macros.fatG },
    { code: 'carbs_remainder', carbsG: macros.carbsG },
  ];

  return {
    bmrKcal,
    tdeeKcal,
    requestedDeltaKcal,
    kcal: energy.kcal,
    proteinG: macros.proteinG,
    fatG: macros.fatG,
    carbsG: macros.carbsG,
    notes: [...energy.notes, ...macros.notes],
    reasons,
  };
}
