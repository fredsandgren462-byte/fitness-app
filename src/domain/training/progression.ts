import { defaultIncrementKg, ROUTINE_EXERCISE_DEFAULTS } from './constants';
import { loadScore } from './stats';
import type { BodyRegion, Equipment, LoadType, LoggedSet, MovementPattern } from './types';

/**
 * Double progression: stay at a weight until every set reaches the top of the rep range, then add
 * weight and drop back to the bottom of the range. The ACSM position stand recommends a 2–10 %
 * load increase once the current load can be done for 1–2 reps more than the target (American
 * College of Sports Medicine. Progression models in resistance training for healthy adults. Med
 * Sci Sports Exerc. 2009;41(3):687–708). +2.5 kg on upper-body and +5 kg on lower-body lifts are
 * within that range for most people; both are editable in Training settings.
 */
export const DEFAULT_PROGRESSION_KG = { upperKg: 2.5, lowerKg: 5 } as const;
/** Allowed range for the editable steps (smallest common fractional plate to a big jump). */
export const PROGRESSION_STEP_LIMITS_KG = { min: 0.25, max: 20 } as const;

const LOWER_PATTERNS: readonly MovementPattern[] = ['squat', 'hinge', 'lunge'];
/** Equipment that comes in fixed steps: use the step, not the upper/lower setting. */
const FIXED_STEP: readonly Equipment[] = ['dumbbell', 'kettlebell', 'band', 'cardio_machine'];

export interface ProgressionExercise {
  loadType: LoadType;
  region: BodyRegion;
  pattern: MovementPattern;
  equipment: Equipment;
  incrementKg: number | null;
}

export function progressionStepKg(
  ex: ProgressionExercise,
  increments: { upperKg: number; lowerKg: number },
): number {
  if (ex.incrementKg) return ex.incrementKg;
  if (FIXED_STEP.includes(ex.equipment)) return defaultIncrementKg(ex.equipment);
  return ex.region === 'lower' || LOWER_PATTERNS.includes(ex.pattern)
    ? increments.lowerKg
    : increments.upperKg;
}

interface RangeInfo {
  repMin: number;
  repMax: number;
  /** No rep range was set (freestyle): the default 8–12 was used. */
  defaultRange: boolean;
}

export type Progression =
  | (RangeInfo & {
      kind: 'increase';
      fromKg: number;
      toKg: number;
      stepKg: number;
      /** Reps reached last time at fromKg. */
      reps: number[];
    })
  | (RangeInfo & {
      kind: 'hold';
      loadKg: number;
      reps: number[];
      /** below_min: a set fell short of the range; in_range: keep adding reps; too_few_sets. */
      reason: 'below_min' | 'in_range' | 'too_few_sets';
      targetSets: number | null;
    });

/**
 * What to do next session, from the last session's working sets (warm-ups and drop sets left out).
 * Null when it does not apply: no history, or a timed/cardio exercise.
 */
export function suggestProgression(input: {
  exercise: ProgressionExercise;
  repMin: number | null;
  repMax: number | null;
  targetSets: number | null;
  last: readonly LoggedSet[];
  increments: { upperKg: number; lowerKg: number };
}): Progression | null {
  const { exercise: ex } = input;
  if (ex.loadType === 'time' || ex.loadType === 'distance_time') return null;
  const work = input.last.filter(
    (s) =>
      (s.setType === 'working' || s.setType === 'failure') && s.loadKg !== null && s.reps !== null,
  );
  if (work.length === 0) return null;

  const defaultRange = input.repMin === null || input.repMax === null;
  const repMin = input.repMin ?? ROUTINE_EXERCISE_DEFAULTS.repMin;
  const repMax = Math.max(repMin, input.repMax ?? ROUTINE_EXERCISE_DEFAULTS.repMax);
  const range = { repMin, repMax, defaultRange };

  const topScore = Math.max(...work.map((s) => loadScore(ex.loadType, s.loadKg as number)));
  const atTop = work.filter((s) => loadScore(ex.loadType, s.loadKg as number) === topScore);
  const loadKg = atTop[0]?.loadKg as number;
  const reps = atTop.map((s) => s.reps as number);
  const hold = (reason: 'below_min' | 'in_range' | 'too_few_sets'): Progression => ({
    kind: 'hold',
    loadKg,
    reps,
    reason,
    targetSets: input.targetSets,
    ...range,
  });

  if (reps.some((r) => r < repMin)) return hold('below_min');
  // With a planned number of sets, that many must reach the top; without one, every working set.
  const needed = input.targetSets ?? work.length;
  if (atTop.length < needed) return hold('too_few_sets');
  if (reps.some((r) => r < repMax)) return hold('in_range');

  const stepKg = progressionStepKg(ex, input.increments);
  const toKg = ex.loadType === 'assisted' ? Math.max(0, loadKg - stepKg) : loadKg + stepKg;
  if (toKg === loadKg) return hold('in_range');
  return { kind: 'increase', fromKg: loadKg, toKg, stepKg, reps, ...range };
}
