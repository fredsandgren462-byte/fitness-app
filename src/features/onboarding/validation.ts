import { z } from 'zod';
import {
  ACTIVITY_LEVELS,
  DIET_TAGS,
  EXPERIENCE_LEVELS,
  GOALS,
  PROFILE_LIMITS,
  SEXES,
  type Profile,
} from '@/domain/profile/types';

const L = PROFILE_LIMITS;

/** What the onboarding and profile forms hold while editing (anything can be empty). */
export interface ProfileDraft {
  sex: Profile['sex'] | null;
  birthYear: number | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: Profile['activityLevel'] | null;
  goal: Profile['goal'] | null;
  ratePctPerWeek: number | null;
  experience: Profile['experience'] | null;
  dietTags: Profile['dietTags'];
}

export const EMPTY_DRAFT: ProfileDraft = {
  sex: null,
  birthYear: null,
  heightCm: null,
  weightKg: null,
  activityLevel: null,
  goal: null,
  ratePctPerWeek: null,
  experience: null,
  dietTags: [],
};

/** A field error as an i18n key plus its parameters. */
export type FieldError = {
  key: 'validation.required' | 'validation.range' | 'validation.ageRange' | 'validation.notANumber';
  params?: Record<string, number>;
};
export type FieldErrors = Partial<Record<keyof ProfileDraft, FieldError>>;

function rangeNumber(min: number, max: number) {
  return z
    .number({
      error: (iss) => (iss.input === null || iss.input === undefined ? 'required' : 'nan'),
    })
    .refine((n) => Number.isFinite(n), { error: 'nan' })
    .refine((n) => n >= min && n <= max, { error: 'range' });
}

/** Zod schemas per onboarding step. `currentYear` bounds the birth year by the supported ages. */
export function stepSchemas(currentYear: number) {
  const req = { error: 'required' };
  return {
    about: z.object({
      sex: z.enum(SEXES, req),
      birthYear: rangeNumber(currentYear - L.ageYears.max, currentYear - L.ageYears.min).refine(
        Number.isInteger,
        { error: 'range' },
      ),
      heightCm: rangeNumber(L.heightCm.min, L.heightCm.max),
      weightKg: rangeNumber(L.weightKg.min, L.weightKg.max),
    }),
    activity: z.object({ activityLevel: z.enum(ACTIVITY_LEVELS, req) }),
    goal: z.object({
      goal: z.enum(GOALS, req),
      ratePctPerWeek: rangeNumber(L.ratePctPerWeek.min, L.ratePctPerWeek.max),
    }),
    training: z.object({
      experience: z.enum(EXPERIENCE_LEVELS, req),
      dietTags: z.array(z.enum(DIET_TAGS)),
    }),
  };
}
export type StepName = keyof ReturnType<typeof stepSchemas>;

const PARAMS = (
  currentYear: number,
): Partial<Record<keyof ProfileDraft, Record<string, number>>> => ({
  birthYear: {
    min: L.ageYears.min,
    max: L.ageYears.max,
    minYear: currentYear - L.ageYears.max,
    maxYear: currentYear - L.ageYears.min,
  },
  heightCm: { min: L.heightCm.min, max: L.heightCm.max },
  weightKg: { min: L.weightKg.min, max: L.weightKg.max },
  ratePctPerWeek: { min: L.ratePctPerWeek.min, max: L.ratePctPerWeek.max },
});

/** Validates one step; returns i18n-ready errors per field (empty object = valid). */
export function validateStep(
  step: StepName,
  draft: ProfileDraft,
  currentYear: number,
): FieldErrors {
  const result = stepSchemas(currentYear)[step].safeParse(draft);
  if (result.success) return {};
  const errors: FieldErrors = {};
  const params = PARAMS(currentYear);
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof ProfileDraft;
    if (errors[field]) continue;
    const code = issue.message;
    errors[field] =
      code === 'required'
        ? { key: 'validation.required' }
        : code === 'nan'
          ? { key: 'validation.notANumber' }
          : field === 'birthYear'
            ? { key: 'validation.ageRange', params: params.birthYear }
            : { key: 'validation.range', params: params[field] };
  }
  return errors;
}

/** Whole draft → Profile, or null if anything is missing/invalid. */
export function draftToProfile(
  draft: ProfileDraft,
  currentYear: number,
): { profile: Profile; weightKg: number } | null {
  const steps: StepName[] = ['about', 'activity', 'goal', 'training'];
  if (steps.some((s) => Object.keys(validateStep(s, draft, currentYear)).length > 0)) return null;
  const d = draft as { [K in keyof ProfileDraft]: NonNullable<ProfileDraft[K]> };
  return {
    profile: {
      sex: d.sex,
      birthYear: d.birthYear,
      heightCm: d.heightCm,
      activityLevel: d.activityLevel,
      goal: d.goal,
      ratePctPerWeek: d.ratePctPerWeek,
      experience: d.experience,
      dietTags: d.dietTags,
    },
    weightKg: d.weightKg,
  };
}
