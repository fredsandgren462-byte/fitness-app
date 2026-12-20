import { bmrMifflinStJeor, tdeeFromActivity } from './bmr';
import { GOAL_DEFAULTS, KCAL_PER_G } from './constants';
import {
  applyEnergyGuardrails,
  computeTargets,
  dailyEnergyDeltaKcal,
  splitMacros,
  type TargetInput,
} from './targets';

const base: TargetInput = {
  sex: 'male',
  ageYears: 30,
  heightCm: 180,
  weightKg: 80,
  activityLevel: 'moderate',
  goal: 'recomp',
  ratePctPerWeek: 0,
  proteinGPerKg: 1.8,
  fatPct: 25,
  allowBelowBmr: false,
};

describe('bmrMifflinStJeor', () => {
  // Worked example from PLAN.md §5 Phase 1: 10·80 + 6.25·180 − 5·30 + 5 = 1780
  it('matches the hand-worked male example', () => {
    expect(bmrMifflinStJeor({ sex: 'male', weightKg: 80, heightCm: 180, ageYears: 30 })).toBe(1780);
  });
  it('uses −161 for female and the −78 midpoint for unspecified', () => {
    expect(bmrMifflinStJeor({ sex: 'female', weightKg: 80, heightCm: 180, ageYears: 30 })).toBe(
      1614,
    );
    expect(
      bmrMifflinStJeor({ sex: 'unspecified', weightKg: 80, heightCm: 180, ageYears: 30 }),
    ).toBe(1697);
  });
  it.each([
    { weightKg: 0, heightCm: 180, ageYears: 30 },
    { weightKg: 80, heightCm: 50, ageYears: 30 },
    { weightKg: 80, heightCm: 180, ageYears: 10 },
    { weightKg: Number.NaN, heightCm: 180, ageYears: 30 },
  ])('rejects out-of-range input %o', (input) => {
    expect(() => bmrMifflinStJeor({ sex: 'male', ...input })).toThrow(RangeError);
  });
});

describe('tdeeFromActivity', () => {
  it('multiplies by the activity factor', () => {
    expect(tdeeFromActivity(1780, 'moderate')).toBeCloseTo(2759, 6);
    expect(tdeeFromActivity(1000, 'sedentary')).toBeCloseTo(1200, 6);
    expect(tdeeFromActivity(1000, 'very_active')).toBeCloseTo(1900, 6);
  });
});

describe('dailyEnergyDeltaKcal', () => {
  it('converts %BW/week to kcal/day with 7700 kcal/kg', () => {
    expect(dailyEnergyDeltaKcal(-0.5, 80)).toBeCloseTo(-440, 6);
    expect(dailyEnergyDeltaKcal(0.25, 80)).toBeCloseTo(220, 6);
    expect(dailyEnergyDeltaKcal(0, 80)).toBe(0);
  });
});

describe('computeTargets', () => {
  it('maintenance example: 2760 kcal, 144 P, 77 F, 373 C', () => {
    const r = computeTargets(base);
    expect(r.bmrKcal).toBe(1780);
    expect(r.tdeeKcal).toBeCloseTo(2759, 6);
    expect(r).toMatchObject({ kcal: 2760, proteinG: 144, fatG: 77, carbsG: 373, notes: [] });
  });

  it('macros never exceed the energy target', () => {
    const r = computeTargets(base);
    const fromMacros =
      r.proteinG * KCAL_PER_G.protein + r.fatG * KCAL_PER_G.fat + r.carbsG * KCAL_PER_G.carbs;
    expect(Math.abs(fromMacros - r.kcal)).toBeLessThanOrEqual(6); // rounding of three integers
  });

  it('fat loss at −0.5 %/week subtracts 440 kcal', () => {
    const r = computeTargets({
      ...base,
      goal: 'lose_fat',
      ratePctPerWeek: -0.5,
      proteinGPerKg: 2.0,
    });
    expect(r.kcal).toBe(2320);
    expect(r.proteinG).toBe(160);
    expect(r.notes).toEqual([]);
  });

  it('caps the deficit at 25% of TDEE', () => {
    const r = computeTargets({ ...base, goal: 'lose_fat', ratePctPerWeek: -1.5 });
    expect(r.kcal).toBe(2070); // ceil10(0.75 × 2759)
    expect(r.notes).toEqual([
      { code: 'deficit_capped', requestedKcal: 1439, cappedKcal: 2070, maxDeficitPct: 25 },
    ]);
    expect(r.kcal).toBeGreaterThanOrEqual(0.75 * r.tdeeKcal);
  });

  it('never goes below BMR without an override', () => {
    // Small, older, sedentary: BMR 957.75, TDEE 1149.3; 25% cap → 862 < BMR → floor.
    const small: TargetInput = {
      ...base,
      sex: 'female',
      ageYears: 60,
      heightCm: 155,
      weightKg: 45,
      activityLevel: 'sedentary',
      goal: 'lose_fat',
      ratePctPerWeek: -1,
      proteinGPerKg: 2.0,
    };
    const r = computeTargets(small);
    expect(r.kcal).toBe(960);
    expect(r.kcal).toBeGreaterThanOrEqual(r.bmrKcal);
    expect(r.notes.map((n) => n.code)).toEqual(['deficit_capped', 'bmr_floor']);
  });

  it('allows going below BMR only with the explicit override, and still caps the deficit', () => {
    const small: TargetInput = {
      ...base,
      sex: 'female',
      ageYears: 60,
      heightCm: 155,
      weightKg: 45,
      activityLevel: 'sedentary',
      goal: 'lose_fat',
      ratePctPerWeek: -1,
      proteinGPerKg: 2.0,
      allowBelowBmr: true,
    };
    const r = computeTargets(small);
    expect(r.kcal).toBe(870); // ceil10(862), the 25% cap still holds
    expect(r.kcal).toBeLessThan(r.bmrKcal);
    expect(r.notes.map((n) => n.code)).toEqual(['deficit_capped', 'below_bmr_override']);
  });

  it('adds a surplus for muscle gain', () => {
    const r = computeTargets({ ...base, goal: 'build_muscle', ratePctPerWeek: 0.25 });
    expect(r.kcal).toBe(2980); // 2759 + 220 = 2979 → 2980
  });

  it('records every explanation step in order', () => {
    const r = computeTargets(base);
    expect(r.reasons.map((x) => x.code)).toEqual([
      'bmr_mifflin',
      'tdee_activity',
      'goal_rate',
      'protein_per_kg',
      'fat_pct',
      'carbs_remainder',
    ]);
    expect(r.reasons[1]).toMatchObject({ factor: 1.55, tdeeKcal: 2759 });
  });

  it.each([
    { ratePctPerWeek: -2 },
    { ratePctPerWeek: 1.5 },
    { proteinGPerKg: 0.5 },
    { proteinGPerKg: 4 },
    { fatPct: 10 },
    { fatPct: 50 },
  ])('rejects invalid settings %o', (patch) => {
    expect(() => computeTargets({ ...base, ...patch })).toThrow(RangeError);
  });

  it('goal defaults sit inside the evidence range for protein', () => {
    for (const d of Object.values(GOAL_DEFAULTS)) {
      expect(d.proteinGPerKg).toBeGreaterThanOrEqual(1.6);
      expect(d.proteinGPerKg).toBeLessThanOrEqual(2.2);
      expect(d.ratePresets).toContain(d.ratePctPerWeek);
    }
  });
});

describe('applyEnergyGuardrails', () => {
  it('leaves a safe target alone (rounded to 10)', () => {
    expect(
      applyEnergyGuardrails({
        requestedKcal: 2324,
        tdeeKcal: 2759,
        bmrKcal: 1780,
        allowBelowBmr: false,
      }),
    ).toEqual({
      kcal: 2320,
      notes: [],
    });
  });
  it('rounds up when a floor applies so the floor is never broken', () => {
    const r = applyEnergyGuardrails({
      requestedKcal: 1500,
      tdeeKcal: 1900,
      bmrKcal: 1781,
      allowBelowBmr: false,
    });
    expect(r.kcal).toBe(1790);
  });
});

describe('splitMacros', () => {
  it('drops fat to the 20% floor, then clamps carbs at 0', () => {
    // 1200 kcal with 300 g protein (= 1200 kcal) leaves nothing for fat or carbs.
    const r = splitMacros(1200, 300, 25);
    expect(r.fatG).toBe(27); // 20% of 1200 / 9
    expect(r.carbsG).toBe(0);
    expect(r.notes.map((n) => n.code)).toEqual(['fat_reduced_to_floor', 'carbs_floored']);
  });
  it('only lowers fat when needed', () => {
    const r = splitMacros(2000, 200, 25);
    expect(r).toEqual({ proteinG: 200, fatG: 56, carbsG: 174, notes: [] });
  });
  it('handles fat at the floor already', () => {
    const r = splitMacros(1000, 250, 20);
    expect(r.notes.map((n) => n.code)).toEqual(['carbs_floored']);
  });
});
