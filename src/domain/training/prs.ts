import { setE1rm } from './e1rm';
import { loadScore } from './stats';
import { volumeLoadKg } from './volume';
import { effectiveLoadKg, type LoadType, type LoggedSet } from './types';

/**
 * Personal records. Each kind compares against everything logged BEFORE:
 * - max_load: heaviest load (least assistance on assisted lifts), any reps
 * - reps_at_load: most reps at a load, compared with every earlier set at that load or heavier
 * - e1rm: best Epley e1RM (sets of ≤ 10 reps)
 * - session_volume: most kg × reps in one session
 * Warm-ups never count. A first session only sets the baseline: it is not a "record broken".
 */
export const PR_KINDS = ['max_load', 'reps_at_load', 'e1rm', 'session_volume'] as const;
export type PrKind = (typeof PR_KINDS)[number];

export interface PrSet extends LoggedSet {
  id: string;
  completedAt: number;
}

export interface PrSession {
  workoutId: string;
  startedAt: number;
  bodyweightKg: number | null;
  sets: readonly PrSet[];
}

export interface PrEvent {
  kind: PrKind;
  workoutId: string;
  /** The set that did it (null for session volume). */
  setId: string | null;
  achievedAt: number;
  value: number;
  previous: number;
  /** Logged load and reps of the set (null for session volume). */
  loadKg: number | null;
  reps: number | null;
}

/** A record found while logging, for the celebration and its explanation. */
export interface SetPr {
  kind: PrKind;
  value: number;
  previous: number;
  loadKg: number | null;
  reps: number | null;
}

interface Bests {
  load: number | null;
  e1rm: number | null;
  volume: number | null;
  /** (load score, reps) of every eligible set so far. */
  sets: { score: number; reps: number }[];
}

const emptyBests = (): Bests => ({ load: null, e1rm: null, volume: null, sets: [] });
const usesLoad = (t: LoadType) => t === 'external' || t === 'bodyweight_plus' || t === 'assisted';

interface Scored {
  set: PrSet;
  score: number;
  reps: number;
  e1rm: number | null;
}

function eligible(loadType: LoadType, sets: readonly PrSet[], bodyweightKg: number | null) {
  const out: Scored[] = [];
  for (const s of sets) {
    if (s.setType === 'warmup' || s.loadKg === null || s.reps === null || s.reps < 1) continue;
    if (loadType === 'external' && s.loadKg <= 0) continue;
    const e1rm = setE1rm({
      setType: s.setType,
      effectiveLoadKg: effectiveLoadKg(loadType, s.loadKg, bodyweightKg),
      reps: s.reps,
    });
    out.push({ set: s, score: loadScore(loadType, s.loadKg), reps: s.reps, e1rm });
  }
  return out;
}

function bestRepsAtOrAbove(b: Bests, score: number): number | null {
  let best: number | null = null;
  for (const s of b.sets) if (s.score >= score && (best === null || s.reps > best)) best = s.reps;
  return best;
}

function fold(b: Bests, scored: readonly Scored[], volume: number | null): Bests {
  const next: Bests = { ...b, sets: [...b.sets] };
  for (const s of scored) {
    next.load = next.load === null ? s.score : Math.max(next.load, s.score);
    if (s.e1rm !== null) next.e1rm = next.e1rm === null ? s.e1rm : Math.max(next.e1rm, s.e1rm);
    next.sets.push({ score: s.score, reps: s.reps });
  }
  if (volume !== null) next.volume = next.volume === null ? volume : Math.max(next.volume, volume);
  return next;
}

const fromScore = (loadType: LoadType, score: number) => (loadType === 'assisted' ? -score : score);

/** Replays history in order and returns every record broken (at most one per kind per session). */
export function detectPrs(loadType: LoadType, sessions: readonly PrSession[]): PrEvent[] {
  if (!usesLoad(loadType)) return [];
  const ordered = [...sessions].sort(
    (a, b) => a.startedAt - b.startedAt || a.workoutId.localeCompare(b.workoutId),
  );
  const events: PrEvent[] = [];
  let bests = emptyBests();
  for (const session of ordered) {
    const scored = eligible(loadType, session.sets, session.bodyweightKg);
    const volume = volumeLoadKg(loadType, session.sets, session.bodyweightKg);
    const event = (kind: PrKind, s: Scored | null, value: number, previous: number): PrEvent => ({
      kind,
      workoutId: session.workoutId,
      setId: s?.set.id ?? null,
      achievedAt: s?.set.completedAt ?? session.startedAt,
      value,
      previous,
      loadKg: s?.set.loadKg ?? null,
      reps: s?.reps ?? null,
    });

    const top = scored.reduce<Scored | null>(
      (best, s) =>
        !best || s.score > best.score || (s.score === best.score && s.reps > best.reps) ? s : best,
      null,
    );
    if (top && bests.load !== null && top.score > bests.load) {
      events.push(
        event('max_load', top, fromScore(loadType, top.score), fromScore(loadType, bests.load)),
      );
    }

    let repsPr: { s: Scored; previous: number } | null = null;
    for (const s of scored) {
      const previous = bestRepsAtOrAbove(bests, s.score);
      if (previous === null || s.reps <= previous) continue;
      if (
        !repsPr ||
        s.score > repsPr.s.score ||
        (s.score === repsPr.s.score && s.reps > repsPr.s.reps)
      )
        repsPr = { s, previous };
    }
    if (repsPr) events.push(event('reps_at_load', repsPr.s, repsPr.s.reps, repsPr.previous));

    const topE1rm = scored.reduce<Scored | null>(
      (best, s) => (s.e1rm !== null && (!best || s.e1rm > (best.e1rm ?? -1)) ? s : best),
      null,
    );
    if (topE1rm && topE1rm.e1rm !== null && bests.e1rm !== null && topE1rm.e1rm > bests.e1rm) {
      events.push(event('e1rm', topE1rm, topE1rm.e1rm, bests.e1rm));
    }

    if (volume !== null && bests.volume !== null && volume > bests.volume) {
      events.push(event('session_volume', null, volume, bests.volume));
    }
    bests = fold(bests, scored, volume);
  }
  return events;
}

/**
 * Records a set breaks the moment it is logged: better than every earlier session AND every
 * earlier set today. Session volume is reported once, when today's total first passes the record.
 */
export function setPrs(
  loadType: LoadType,
  history: readonly PrSession[],
  today: { bodyweightKg: number | null; before: readonly PrSet[]; set: PrSet },
): SetPr[] {
  if (!usesLoad(loadType)) return [];
  let past = emptyBests();
  for (const s of history) {
    past = fold(
      past,
      eligible(loadType, s.sets, s.bodyweightKg),
      volumeLoadKg(loadType, s.sets, s.bodyweightKg),
    );
  }
  const earlier = fold(past, eligible(loadType, today.before, today.bodyweightKg), null);
  const [s] = eligible(loadType, [today.set], today.bodyweightKg);
  const out: SetPr[] = [];
  if (!s) return out;
  const pr = (kind: PrKind, value: number, previous: number): SetPr => ({
    kind,
    value,
    previous,
    loadKg: s.set.loadKg,
    reps: s.reps,
  });

  if (past.load !== null && earlier.load !== null && s.score > earlier.load) {
    out.push(pr('max_load', fromScore(loadType, s.score), fromScore(loadType, earlier.load)));
  }
  const prevReps = past.sets.length > 0 ? bestRepsAtOrAbove(earlier, s.score) : null;
  if (prevReps !== null && s.reps > prevReps) out.push(pr('reps_at_load', s.reps, prevReps));
  if (s.e1rm !== null && past.e1rm !== null && earlier.e1rm !== null && s.e1rm > earlier.e1rm) {
    out.push(pr('e1rm', s.e1rm, earlier.e1rm));
  }
  if (past.volume !== null) {
    const before = volumeLoadKg(loadType, today.before, today.bodyweightKg) ?? 0;
    const after = volumeLoadKg(loadType, [...today.before, today.set], today.bodyweightKg) ?? 0;
    if (before <= past.volume && after > past.volume) {
      out.push({
        kind: 'session_volume',
        value: after,
        previous: past.volume,
        loadKg: null,
        reps: null,
      });
    }
  }
  return out;
}
