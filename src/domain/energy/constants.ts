import type { ActivityLevel, Goal } from '../profile/types';

/**
 * Evidence-based defaults. Each constant names its source so the app can show it
 * (Settings → Sources) and so reviewers can check it.
 */

/**
 * Energy content of body-mass change.
 * ≈7700 kcal/kg is the classic approximation (3500 kcal/lb). Hall KD, "What is the required energy
 * deficit per unit weight loss?", Int J Obes 2008, shows the real value varies with body composition
 * and over time, so the app labels it as an approximation and adapts from real data (Phase 5).
 */
export const KCAL_PER_KG_BODY_MASS = 7700;

/**
 * Activity multipliers applied to BMR. Standard values used with Mifflin–St Jeor in practice;
 * they are estimates, which is why Phase 5 replaces them with an adaptive estimate from real data.
 */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/**
 * Protein. Morton RW et al., Br J Sports Med 2018 (meta-analysis): gains in fat-free mass plateau
 * around 1.6 g/kg/day, upper 95% CI ≈ 2.2 g/kg/day. Helms ER et al., IJSNEM 2014: needs are higher
 * in an energy deficit, hence 2.0 by default for fat loss and recomposition.
 */
export const PROTEIN_EVIDENCE_RANGE_G_PER_KG = { min: 1.6, max: 2.2 } as const;

/**
 * Fat floor. The brief asks for ≥20–25% of energy; 25% is the default, 20% is the hard floor the
 * engine may fall back to when protein is very high relative to energy.
 */
export const DEFAULT_FAT_PCT = 25;
export const FAT_FLOOR_PCT = 20;

/** Never suggest a deficit larger than this share of TDEE. */
export const MAX_DEFICIT_PCT_OF_TDEE = 25;

/** Atwater general factors (FAO, "Food energy – methods of analysis and conversion factors", 2003). */
export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

/**
 * Rate defaults, % of body weight per week.
 * Loss: 0.5–1.0 %/week helps retain lean mass (Helms ER et al., IJSNEM 2014).
 * Gain: ≈0.25–0.5 %/week for trained lifters (Iraki J et al., Sports 2019, off-season bodybuilding review).
 */
export const GOAL_DEFAULTS: Record<
  Goal,
  { proteinGPerKg: number; ratePctPerWeek: number; ratePresets: readonly number[] }
> = {
  lose_fat: { proteinGPerKg: 2.0, ratePctPerWeek: -0.5, ratePresets: [-0.25, -0.5, -0.75, -1.0] },
  build_muscle: { proteinGPerKg: 1.8, ratePctPerWeek: 0.25, ratePresets: [0.1, 0.25, 0.5] },
  recomp: { proteinGPerKg: 2.0, ratePctPerWeek: 0, ratePresets: [0] },
  strength: { proteinGPerKg: 1.8, ratePctPerWeek: 0, ratePresets: [0, 0.1, 0.25] },
};
