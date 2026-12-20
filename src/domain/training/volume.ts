import {
  effectiveLoadKg,
  type LoadType,
  type LoggedSet,
  type Muscle,
  type MuscleRole,
} from './types';

/**
 * Weekly hard sets per muscle: 10–20 is the evidence-based range for muscle growth (Schoenfeld BJ,
 * Ogborn D, Krieger JW. Dose-response relationship between weekly resistance training volume and
 * increases in muscle mass: a systematic review and meta-analysis. J Sports Sci.
 * 2017;35(11):1073–1082).
 */
export const WEEKLY_HARD_SETS = { min: 10, max: 20 } as const;

/**
 * A "hard" set is a non-warm-up set taken close to failure. Muscle growth is similar for sets
 * stopped a few reps short of failure (Refalo MC, Helms ER, Trexler ET, Hamilton DL, Fyfe JJ.
 * Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy: a
 * systematic review with meta-analysis. Sports Med. 2023;53(3):649–665), so a set counts unless
 * its logged effort says it was easier than 4 reps in reserve (RPE 6 on the RIR-based scale:
 * Zourdos MC, et al. J Strength Cond Res. 2016;30(1):267–275). No effort logged = counts.
 */
export const HARD_SET_MAX_RIR = 4;
export const HARD_SET_MIN_RPE = 6;

/** Sets for a muscle that only assists (e.g. triceps in a bench press) count half. */
export const SECONDARY_MUSCLE_FACTOR = 0.5;

export function isHardSet(set: Pick<LoggedSet, 'setType' | 'rir' | 'rpe'>): boolean {
  if (set.setType === 'warmup') return false;
  if (set.rir !== null && set.rir > HARD_SET_MAX_RIR) return false;
  if (set.rpe !== null && set.rpe < HARD_SET_MIN_RPE) return false;
  return true;
}

export type MuscleSets = Partial<Record<Muscle, number>>;

/** Hard sets per muscle for a group of exercises (primary = 1, secondary = ½ per set). */
export function hardSetsByMuscle(
  entries: readonly {
    sets: readonly Pick<LoggedSet, 'setType' | 'rir' | 'rpe'>[];
    muscles: readonly { muscle: Muscle; role: MuscleRole }[];
  }[],
): MuscleSets {
  const out: MuscleSets = {};
  for (const e of entries) {
    const hard = e.sets.filter(isHardSet).length;
    if (hard === 0) continue;
    for (const m of e.muscles) {
      const add = hard * (m.role === 'primary' ? 1 : SECONDARY_MUSCLE_FACTOR);
      out[m.muscle] = (out[m.muscle] ?? 0) + add;
    }
  }
  return out;
}

export type VolumeStatus = 'below' | 'within' | 'above';

export function volumeStatus(hardSets: number): VolumeStatus {
  if (hardSets < WEEKLY_HARD_SETS.min) return 'below';
  if (hardSets > WEEKLY_HARD_SETS.max) return 'above';
  return 'within';
}

/**
 * Volume load (kg × reps) of the non-warm-up sets, using the weight actually moved (body weight
 * included for body-weight lifts). Null when there is nothing to add up, e.g. a body-weight lift
 * without a known body weight.
 */
export function volumeLoadKg(
  loadType: LoadType,
  sets: readonly LoggedSet[],
  bodyweightKg: number | null,
): number | null {
  let total = 0;
  let any = false;
  for (const s of sets) {
    if (s.setType === 'warmup' || s.reps === null) continue;
    const load = effectiveLoadKg(loadType, s.loadKg, bodyweightKg);
    if (load === null) continue;
    total += load * s.reps;
    any = true;
  }
  return any ? total : null;
}
