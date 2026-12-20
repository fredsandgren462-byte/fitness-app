/** Profile vocabulary shared by the domain, the DB schema and the UI. */

export const SEXES = ['male', 'female', 'unspecified'] as const;
export type Sex = (typeof SEXES)[number];

export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'active', 'very_active'] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

export const GOALS = ['build_muscle', 'lose_fat', 'recomp', 'strength'] as const;
export type Goal = (typeof GOALS)[number];

export const EXPERIENCE_LEVELS = ['novice', 'intermediate', 'advanced'] as const;
export type Experience = (typeof EXPERIENCE_LEVELS)[number];

export const DIET_TAGS = [
  'vegetarian',
  'vegan',
  'pescatarian',
  'lactose_free',
  'gluten_free',
  'nut_free',
  'no_pork',
] as const;
export type DietTag = (typeof DIET_TAGS)[number];

/** Input ranges accepted anywhere a profile is entered (forms, imports). */
export const PROFILE_LIMITS = {
  heightCm: { min: 120, max: 230 },
  weightKg: { min: 30, max: 300 },
  ageYears: { min: 16, max: 100 },
  /** % of body weight per week; negative = loss. */
  ratePctPerWeek: { min: -1.5, max: 1 },
  proteinGPerKg: { min: 1.2, max: 3.3 },
  fatPct: { min: 20, max: 40 },
} as const;

export interface Profile {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  ratePctPerWeek: number;
  experience: Experience;
  dietTags: DietTag[];
}
