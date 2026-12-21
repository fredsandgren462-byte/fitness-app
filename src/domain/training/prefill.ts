import { fieldsFor, type LoadType, type LoggedSet, type SetType, type SetValues } from './types';

export type PrefillSource = 'progression' | 'previous' | 'today' | 'routine' | 'empty';

export interface SetDraft extends SetValues {
  setType: SetType;
  source: PrefillSource;
}

export interface PrefillInput {
  loadType: LoadType;
  /** Sets already logged for this exercise in this workout, in order. */
  today: readonly LoggedSet[];
  /** Sets logged for this exercise in the most recent earlier workout, in order. */
  previous: readonly LoggedSet[];
  /** Routine rep range, if any (used only when there is no history). */
  repMin: number | null;
  setType?: SetType;
  /**
   * Next load and reps from a double-progression step (suggestProgression → increase). Applies to
   * working sets only; a weight you change today still carries forward.
   */
  progression?: { loadKg: number; reps: number } | null;
}

const ofType = (sets: readonly LoggedSet[], t: SetType) => sets.filter((s) => s.setType === t);
const values = (s: SetValues): SetValues => ({
  loadKg: s.loadKg,
  reps: s.reps,
  durationS: s.durationS,
  distanceM: s.distanceM,
});

/**
 * Values for the next set, so logging it is one tap.
 *
 * 0. A progression step (more weight, back to the bottom of the rep range) → use it for every
 *    working set.
 * 1. Same set last time (the n-th set of this type) → copy it. If the weight was changed on the
 *    previous set today (vs. the same set last time), keep today's weight: a change carries forward.
 * 2. Otherwise repeat today's last set of this type, then last time's last set of this type.
 * 3. No history of this type: today's last set of any type (the first working set after warm-ups
 *    starts from the last warm-up, one + away).
 * 4. No history: reps from the routine's lower bound; weight left empty (added/assisted = 0).
 */
export function prefillNextSet(input: PrefillInput): SetDraft {
  const setType = input.setType ?? 'working';
  const today = ofType(input.today, setType);
  const previous = ofType(input.previous, setType);
  const n = today.length;
  const lastToday = today[n - 1];
  const sameLastTime = previous[n];

  if (input.progression && setType === 'working') {
    const { loadKg, reps } = input.progression;
    const changed = lastToday && lastToday.loadKg !== loadKg;
    return {
      setType,
      source: 'progression',
      loadKg: changed ? lastToday.loadKg : loadKg,
      reps,
      durationS: null,
      distanceM: null,
    };
  }

  if (sameLastTime) {
    const draft: SetDraft = { ...values(sameLastTime), setType, source: 'previous' };
    const lastTodayRef = previous[n - 1];
    if (lastToday && lastTodayRef && lastToday.loadKg !== lastTodayRef.loadKg) {
      draft.loadKg = lastToday.loadKg;
    }
    return draft;
  }
  if (lastToday) return { ...values(lastToday), setType, source: 'today' };
  const lastPrevious = previous[previous.length - 1];
  if (lastPrevious) return { ...values(lastPrevious), setType, source: 'previous' };
  const lastAnyToday = input.today[input.today.length - 1];
  if (lastAnyToday) return { ...values(lastAnyToday), setType, source: 'today' };

  const f = fieldsFor(input.loadType);
  return {
    setType,
    source: input.repMin !== null && f.reps ? 'routine' : 'empty',
    loadKg: input.loadType === 'external' || !f.load ? null : 0,
    reps: f.reps ? input.repMin : null,
    durationS: null,
    distanceM: null,
  };
}

/**
 * The remaining planned sets (shown greyed out until logged): what each would be pre-filled with
 * if every earlier set were logged as suggested.
 */
export function plannedSets(input: PrefillInput & { targetSets: number | null }): SetDraft[] {
  const setType = input.setType ?? 'working';
  const target = input.targetSets ?? 0;
  const done = ofType(input.today, setType).length;
  const result: SetDraft[] = [];
  const simulated: LoggedSet[] = [...input.today];
  for (let i = done; i < target; i++) {
    const draft = prefillNextSet({ ...input, today: simulated, setType });
    result.push(draft);
    simulated.push({ ...values(draft), setType, rir: null, rpe: null });
  }
  return result;
}
