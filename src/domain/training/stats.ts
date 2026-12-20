import { brzycki, setE1rm } from './e1rm';
import { isHardSet, volumeLoadKg } from './volume';
import { effectiveLoadKg, type LoadType, type LoggedSet } from './types';

/**
 * How "heavy" a logged load is, so that higher is always better: more weight or more added
 * weight, but LESS assistance on an assisted machine.
 */
export function loadScore(loadType: LoadType, loadKg: number): number {
  return loadType === 'assisted' ? -loadKg : loadKg;
}

export interface SessionStat {
  /** Best Epley e1RM of the session (kg moved, body weight included), or null. */
  bestE1rmKg: number | null;
  /** Brzycki estimate for that same set, shown alongside. */
  bestE1rmBrzyckiKg: number | null;
  /** Heaviest working load as logged (weight, added weight or assistance) and its best reps. */
  topLoadKg: number | null;
  topReps: number | null;
  volumeKg: number | null;
  hardSets: number;
  /** Non-warm-up sets. */
  workingSets: number;
  /** Timed exercises: the longest set. Cardio: total distance. */
  bestDurationS: number | null;
  totalDistanceM: number | null;
}

/** The per-session numbers that charts and records are built from (stored at save time). */
export function sessionStat(
  loadType: LoadType,
  sets: readonly LoggedSet[],
  bodyweightKg: number | null,
): SessionStat {
  const work = sets.filter((s) => s.setType !== 'warmup');
  let bestE1rm: number | null = null;
  let bestBrzycki: number | null = null;
  let top: { score: number; load: number; reps: number } | null = null;
  for (const s of work) {
    const load = effectiveLoadKg(loadType, s.loadKg, bodyweightKg);
    const e = setE1rm({ setType: s.setType, effectiveLoadKg: load, reps: s.reps });
    if (e !== null && (bestE1rm === null || e > bestE1rm)) {
      bestE1rm = e;
      bestBrzycki = load !== null && s.reps !== null ? brzycki(load, s.reps) : null;
    }
    if (s.loadKg !== null && s.reps !== null && s.reps > 0) {
      const score = loadScore(loadType, s.loadKg);
      if (!top || score > top.score || (score === top.score && s.reps > top.reps)) {
        top = { score, load: s.loadKg, reps: s.reps };
      }
    }
  }
  const durations = work.flatMap((s) => (s.durationS === null ? [] : [s.durationS]));
  const distances = work.flatMap((s) => (s.distanceM === null ? [] : [s.distanceM]));
  return {
    bestE1rmKg: bestE1rm,
    bestE1rmBrzyckiKg: bestBrzycki,
    topLoadKg: top?.load ?? null,
    topReps: top?.reps ?? null,
    volumeKg:
      loadType === 'time' || loadType === 'distance_time'
        ? null
        : volumeLoadKg(loadType, sets, bodyweightKg),
    hardSets: sets.filter(isHardSet).length,
    workingSets: work.length,
    bestDurationS: durations.length > 0 ? Math.max(...durations) : null,
    totalDistanceM: distances.length > 0 ? distances.reduce((a, b) => a + b, 0) : null,
  };
}
