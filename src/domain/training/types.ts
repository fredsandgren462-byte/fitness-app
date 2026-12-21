/** Vocabulary shared by the exercise library, routines and workouts. */

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'smith_machine',
  'ez_bar',
  'trap_bar',
  'cardio_machine',
  'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const MOVEMENT_PATTERNS = [
  'squat',
  'hinge',
  'lunge',
  'push_h',
  'push_v',
  'pull_h',
  'pull_v',
  'carry',
  'isolation',
  'core',
  'cardio',
] as const;
export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

/**
 * How a set's load is entered:
 * - external: weight lifted (kg)
 * - bodyweight_plus: added weight on top of body weight (kg, 0 = body weight only)
 * - assisted: assistance subtracted from body weight (kg)
 * - time: duration only (e.g. plank)
 * - distance_time: distance and duration (cardio)
 */
export const LOAD_TYPES = [
  'external',
  'bodyweight_plus',
  'assisted',
  'time',
  'distance_time',
] as const;
export type LoadType = (typeof LOAD_TYPES)[number];

export const BODY_REGIONS = ['upper', 'lower', 'core', 'full'] as const;
export type BodyRegion = (typeof BODY_REGIONS)[number];

export const MUSCLES = [
  'chest',
  'front_delts',
  'side_delts',
  'rear_delts',
  'triceps',
  'biceps',
  'forearms',
  'lats',
  'upper_back',
  'traps',
  'lower_back',
  'abs',
  'obliques',
  'glutes',
  'quads',
  'hamstrings',
  'adductors',
  'calves',
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const MUSCLE_ROLES = ['primary', 'secondary'] as const;
export type MuscleRole = (typeof MUSCLE_ROLES)[number];

/** Warm-ups never count toward records or hard sets (Phase 2B). */
export const SET_TYPES = ['warmup', 'working', 'drop', 'failure'] as const;
export type SetType = (typeof SET_TYPES)[number];

/** RIR = reps in reserve (default); RPE = rating of perceived exertion (10 = max). */
export const EFFORT_SCALES = ['rir', 'rpe'] as const;
export type EffortScale = (typeof EFFORT_SCALES)[number];

/** The measurable part of a set (what is logged and what is pre-filled). */
export interface SetValues {
  loadKg: number | null;
  reps: number | null;
  durationS: number | null;
  distanceM: number | null;
}

export interface LoggedSet extends SetValues {
  setType: SetType;
  rir: number | null;
  rpe: number | null;
}

/** Which fields a load type uses. */
export function fieldsFor(loadType: LoadType): {
  load: boolean;
  reps: boolean;
  duration: boolean;
  distance: boolean;
} {
  switch (loadType) {
    case 'external':
    case 'bodyweight_plus':
    case 'assisted':
      return { load: true, reps: true, duration: false, distance: false };
    case 'time':
      return { load: false, reps: false, duration: true, distance: false };
    case 'distance_time':
      return { load: false, reps: false, duration: true, distance: true };
  }
}

/** True when the values are complete enough to log for this load type. */
export function isLoggable(loadType: LoadType, v: SetValues): boolean {
  const f = fieldsFor(loadType);
  const positive = (n: number | null) => n !== null && Number.isFinite(n) && n > 0;
  const nonNegative = (n: number | null) => n !== null && Number.isFinite(n) && n >= 0;
  if (f.load && !nonNegative(v.loadKg)) return false;
  if (loadType === 'external' && !positive(v.loadKg)) return false;
  if (f.reps && !(positive(v.reps) && Number.isInteger(v.reps))) return false;
  if (f.duration && !positive(v.durationS)) return false;
  if (f.distance && !positive(v.distanceM)) return false;
  return true;
}

/**
 * The weight actually moved, for bodyweight and assisted lifts.
 * Returns null when body weight is needed but unknown.
 */
export function effectiveLoadKg(
  loadType: LoadType,
  loadKg: number | null,
  bodyweightKg: number | null,
): number | null {
  switch (loadType) {
    case 'external':
      return loadKg;
    case 'bodyweight_plus':
      return bodyweightKg === null ? null : bodyweightKg + (loadKg ?? 0);
    case 'assisted':
      return bodyweightKg === null ? null : Math.max(0, bodyweightKg - (loadKg ?? 0));
    case 'time':
    case 'distance_time':
      return null;
  }
}
