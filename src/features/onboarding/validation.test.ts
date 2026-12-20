import { draftToProfile, EMPTY_DRAFT, validateStep, type ProfileDraft } from './validation';

const full: ProfileDraft = {
  sex: 'female',
  birthYear: 1990,
  heightCm: 168,
  weightKg: 64.5,
  activityLevel: 'light',
  goal: 'build_muscle',
  ratePctPerWeek: 0.25,
  experience: 'novice',
  dietTags: ['vegetarian'],
};

describe('validateStep', () => {
  it('reports every missing field as required', () => {
    expect(validateStep('about', EMPTY_DRAFT, 2026)).toEqual({
      sex: { key: 'validation.required' },
      birthYear: { key: 'validation.required' },
      heightCm: { key: 'validation.required' },
      weightKg: { key: 'validation.required' },
    });
  });
  it('reports out-of-range values with their limits', () => {
    const e = validateStep(
      'about',
      { ...full, heightCm: 300, weightKg: 10, birthYear: 2015 },
      2026,
    );
    expect(e.heightCm).toEqual({ key: 'validation.range', params: { min: 120, max: 230 } });
    expect(e.weightKg).toEqual({ key: 'validation.range', params: { min: 30, max: 300 } });
    expect(e.birthYear).toEqual({
      key: 'validation.ageRange',
      params: { min: 16, max: 100, minYear: 1926, maxYear: 2010 },
    });
  });
  it('accepts the edges of each range', () => {
    expect(
      validateStep('about', { ...full, heightCm: 120, weightKg: 300, birthYear: 2010 }, 2026),
    ).toEqual({});
    expect(validateStep('about', { ...full, birthYear: 1926 }, 2026)).toEqual({});
  });
  it('rejects a fractional birth year and NaN', () => {
    expect(validateStep('about', { ...full, birthYear: 1990.5 }, 2026).birthYear?.key).toBe(
      'validation.ageRange',
    );
    expect(validateStep('about', { ...full, heightCm: Number.NaN }, 2026).heightCm?.key).toBe(
      'validation.notANumber',
    );
  });
  it('validates the other steps', () => {
    expect(validateStep('activity', EMPTY_DRAFT, 2026)).toEqual({
      activityLevel: { key: 'validation.required' },
    });
    expect(validateStep('goal', { ...full, ratePctPerWeek: null }, 2026)).toEqual({
      ratePctPerWeek: { key: 'validation.required' },
    });
    expect(validateStep('training', full, 2026)).toEqual({});
  });
});

describe('draftToProfile', () => {
  it('returns the profile and weight for a complete draft', () => {
    expect(draftToProfile(full, 2026)).toEqual({
      profile: {
        sex: 'female',
        birthYear: 1990,
        heightCm: 168,
        activityLevel: 'light',
        goal: 'build_muscle',
        ratePctPerWeek: 0.25,
        experience: 'novice',
        dietTags: ['vegetarian'],
      },
      weightKg: 64.5,
    });
  });
  it('returns null when anything is missing', () => {
    expect(draftToProfile({ ...full, experience: null }, 2026)).toBeNull();
  });
});
