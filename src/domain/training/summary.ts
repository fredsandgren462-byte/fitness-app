import type { LoadType, LoggedSet } from './types';

export type SetSummary =
  | { kind: 'load'; groups: { loadKg: number; reps: number[] }[] }
  | { kind: 'time'; durationsS: number[] }
  | { kind: 'distance'; items: { distanceM: number; durationS: number | null }[] }
  | { kind: 'none' };

/**
 * Compact description of a session's sets for "Last time: 80 kg × 8, 8, 7".
 * Warm-ups are left out unless they are all there is. Consecutive sets at the same weight are
 * grouped: [80×8, 80×8, 82.5×6] → 80 kg × 8, 8 · 82.5 kg × 6.
 */
export function summarizeSets(loadType: LoadType, sets: readonly LoggedSet[]): SetSummary {
  const work = sets.filter((s) => s.setType !== 'warmup');
  const use = work.length > 0 ? work : sets;
  if (use.length === 0) return { kind: 'none' };

  switch (loadType) {
    case 'time':
      return {
        kind: 'time',
        durationsS: use.flatMap((s) => (s.durationS === null ? [] : [s.durationS])),
      };
    case 'distance_time':
      return {
        kind: 'distance',
        items: use.flatMap((s) =>
          s.distanceM === null ? [] : [{ distanceM: s.distanceM, durationS: s.durationS }],
        ),
      };
    default: {
      const groups: { loadKg: number; reps: number[] }[] = [];
      for (const s of use) {
        if (s.reps === null) continue;
        const load = s.loadKg ?? 0;
        const last = groups[groups.length - 1];
        if (last && last.loadKg === load) last.reps.push(s.reps);
        else groups.push({ loadKg: load, reps: [s.reps] });
      }
      return groups.length > 0 ? { kind: 'load', groups } : { kind: 'none' };
    }
  }
}
