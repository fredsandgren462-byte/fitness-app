import type { Equipment, MovementPattern } from './types';

/**
 * Default rest between sets, in seconds. Editable in Settings → Training and per routine exercise.
 * Multi-joint lifts: 2 min. Rest periods of 2 min or more support strength (Grgic J, et al. Effects
 * of rest interval duration in resistance training on measures of muscular strength: a systematic
 * review. Sports Med. 2018;48(1):137–151) and muscle growth (Schoenfeld BJ, et al. Longer interset
 * rest periods enhance muscle strength and hypertrophy in resistance-trained men. J Strength Cond
 * Res. 2016;30(7):1805–1812).
 * Isolation/core: 90 s, within the 1–2 min the ACSM suggests for assistance exercises (American
 * College of Sports Medicine. Progression models in resistance training for healthy adults. Med
 * Sci Sports Exerc. 2009;41(3):687–708).
 */
export const DEFAULT_REST_COMPOUND_S = 120;
export const DEFAULT_REST_ISOLATION_S = 90;
export const REST_LIMITS_S = { min: 0, max: 600, step: 15 } as const;

/** Standard Olympic bar and the common plate sizes in commercial gyms (editable in Settings). */
export const DEFAULT_BAR_KG = 20;
export const DEFAULT_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
export const PLATE_OPTIONS_KG = [50, 25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5, 0.25] as const;

/**
 * Starting point for a new routine exercise (editable). Sets taken close to failure build muscle
 * across a wide range of loads; ~6–12+ reps is a practical middle (Schoenfeld BJ, et al. Loading
 * recommendations for muscle strength, hypertrophy, and local endurance: a re-examination of the
 * repetition continuum. Sports. 2021;9(2):32).
 */
export const ROUTINE_EXERCISE_DEFAULTS = { targetSets: 3, repMin: 8, repMax: 12 } as const;
export const ROUTINE_LIMITS = {
  targetSets: { min: 1, max: 10 },
  reps: { min: 1, max: 50 },
} as const;

/** + / − step for the weight field: the smallest jump usually available on that equipment. */
export function defaultIncrementKg(equipment: Equipment): number {
  switch (equipment) {
    case 'barbell':
    case 'ez_bar':
    case 'trap_bar':
    case 'smith_machine':
    case 'machine':
    case 'cable':
    case 'bodyweight':
    case 'other':
      return 2.5;
    case 'dumbbell':
      return 2;
    case 'kettlebell':
      return 4;
    case 'band':
    case 'cardio_machine':
      return 1;
  }
}

export function defaultRestS(
  pattern: MovementPattern,
  settings: { restCompoundS: number; restIsolationS: number },
): number {
  switch (pattern) {
    case 'cardio':
      return 0;
    case 'isolation':
    case 'core':
      return settings.restIsolationS;
    default:
      return settings.restCompoundS;
  }
}

/** Sanity limits for logged values (reject typos like 800 kg or 5000 reps). */
export const SET_LIMITS = {
  loadKg: { min: 0, max: 1000 },
  reps: { min: 1, max: 1000 },
  durationS: { min: 1, max: 24 * 3600 },
  distanceM: { min: 1, max: 1_000_000 },
  rir: { min: 0, max: 10 },
  rpe: { min: 1, max: 10 },
} as const;
