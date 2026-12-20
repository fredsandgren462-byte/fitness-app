/**
 * Estimated one-rep max (e1RM) from a set of several reps.
 *
 * Epley (the one number used for charts, records and stall checks):
 *   1RM = load × (1 + reps / 30)
 *   Epley B. Poundage chart. In: Boyd Epley Workout. Lincoln, NE: Body Enterprises; 1985.
 * Brzycki (shown alongside, labelled):
 *   1RM = load × 36 / (37 − reps)
 *   Brzycki M. Strength testing—predicting a one-rep max from reps-to-fatigue. J Phys Educ Recreat
 *   Dance. 1993;64(1):88–90.
 *
 * Both get less accurate as reps rise, so only sets of up to 10 reps are used. A single rep is
 * the lift itself (Epley's formula would add 3 %).
 */

export const E1RM_MAX_REPS = 10;

const valid = (loadKg: number, reps: number) =>
  Number.isFinite(loadKg) && loadKg > 0 && Number.isInteger(reps) && reps >= 1;

export function epley(loadKg: number, reps: number): number {
  if (!valid(loadKg, reps)) throw new RangeError('load must be > 0 and reps a positive integer');
  return reps === 1 ? loadKg : loadKg * (1 + reps / 30);
}

export function brzycki(loadKg: number, reps: number): number {
  if (!valid(loadKg, reps)) throw new RangeError('load must be > 0 and reps a positive integer');
  if (reps >= 37) throw new RangeError('Brzycki is undefined from 37 reps');
  return (loadKg * 36) / (37 - reps);
}

/**
 * Epley e1RM of one set, or null when it should not count: warm-ups, more than 10 reps, or no
 * load (body-weight lifts need the body weight to know the load; see effectiveLoadKg).
 */
export function setE1rm(set: {
  setType: string;
  effectiveLoadKg: number | null;
  reps: number | null;
}): number | null {
  const { effectiveLoadKg: load, reps } = set;
  if (set.setType === 'warmup' || load === null || reps === null) return null;
  if (reps > E1RM_MAX_REPS || !valid(load, reps)) return null;
  return epley(load, reps);
}
