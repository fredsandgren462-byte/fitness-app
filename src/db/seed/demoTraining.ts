import type { Rng } from '@/domain/random/prng';
import { suggestProgression } from '@/domain/training/progression';
import { deloadLoadKg } from '@/domain/training/stalls';
import { effectiveLoadKg, type SetType } from '@/domain/training/types';
import { dayKeyFor, DAY_MS, MINUTE_MS } from '@/domain/time/dayKey';
import type { OffsetResolver } from '@/domain/time/localTime';
import { rebuildDerived } from '../derived/training';
import { createRoutineRepo } from '../repositories/routines';
import { selectExercise, syncExerciseCatalog, type Exercise } from '../repositories/exercises';
import { setEntry, workout, workoutExercise } from '../schema';
import { seededExerciseId } from './exerciseCatalog';
import type { AppDatabase, RepoDeps } from '../types';

/**
 * A made-up lifter's training: an upper/lower split on Mon, Tue, Thu and Fri, following the app's
 * own double-progression rule (suggestProgression) so the history and the suggestions agree.
 * Strength ("capacity", an e1RM) grows a little each session. Two stories are built in:
 * - Bench press stops improving about five weeks before today → the stall flag suggests a deload.
 * - Squat stalls mid-way, takes a deload week, then sets new records.
 */

interface Lift {
  key: string;
  sets: number;
  repMin: number;
  repMax: number;
  /** Starting load (added weight for pull-ups). */
  startKg: number;
  /** Reps the lifter can do at the starting load (sets the starting capacity). */
  startReps: number;
  /** e1RM gained per session, by day of the 90 (plateaus and deloads). */
  gain: (day: number) => number;
  warmups?: [fraction: number, reps: number][];
  /** Days on which this lift is deloaded (a week ~10 % lighter). */
  deload?: (day: number) => boolean;
}

interface Timed {
  key: string;
  sets: number;
  startS: number;
  gainS: number;
}

const UPPER: Lift[] = [
  {
    key: 'barbell_bench_press',
    sets: 3,
    repMin: 6,
    repMax: 10,
    startKg: 80,
    startReps: 8,
    gain: (d) => (d < 50 ? 0.9 : 0),
    warmups: [
      [0.25, 10],
      [0.6, 5],
    ],
  },
  {
    key: 'barbell_row',
    sets: 3,
    repMin: 8,
    repMax: 12,
    startKg: 70,
    startReps: 9,
    gain: () => 0.35,
  },
  {
    key: 'overhead_press',
    sets: 3,
    repMin: 6,
    repMax: 10,
    startKg: 45,
    startReps: 7,
    gain: () => 0.2,
  },
  { key: 'pull_up', sets: 3, repMin: 6, repMax: 10, startKg: 0, startReps: 7, gain: () => 0.5 },
  {
    key: 'lateral_raise',
    sets: 3,
    repMin: 12,
    repMax: 20,
    startKg: 10,
    startReps: 14,
    gain: () => 0.06,
  },
  {
    key: 'triceps_pushdown',
    sets: 3,
    repMin: 10,
    repMax: 15,
    startKg: 30,
    startReps: 11,
    gain: () => 0.15,
  },
];

const LOWER: Lift[] = [
  {
    key: 'back_squat',
    sets: 3,
    repMin: 5,
    repMax: 8,
    startKg: 100,
    startReps: 6,
    gain: (d) => (d >= 28 && d < 53 ? 0 : 1.2),
    deload: (d) => d >= 53 && d < 60,
    warmups: [
      [0.2, 8],
      [0.6, 5],
    ],
  },
  {
    key: 'romanian_deadlift',
    sets: 3,
    repMin: 8,
    repMax: 12,
    startKg: 90,
    startReps: 9,
    gain: () => 0.5,
  },
  {
    key: 'leg_press',
    sets: 3,
    repMin: 10,
    repMax: 15,
    startKg: 160,
    startReps: 11,
    gain: () => 1.6,
  },
  {
    key: 'lying_leg_curl',
    sets: 3,
    repMin: 10,
    repMax: 15,
    startKg: 40,
    startReps: 11,
    gain: () => 0.2,
  },
  {
    key: 'standing_calf_raise',
    sets: 3,
    repMin: 10,
    repMax: 15,
    startKg: 80,
    startReps: 12,
    gain: () => 0.3,
  },
];

const PLANK: Timed = { key: 'plank', sets: 3, startS: 45, gainS: 1 };

const SCHEDULE: Record<number, 'upper' | 'lower'> = {
  1: 'upper',
  2: 'lower',
  4: 'upper',
  5: 'lower',
};
const SKIP_CHANCE = 0.07;
const SET_GAP_MIN = 3;

const epleyReps = (capacityKg: number, loadKg: number) =>
  Math.floor(30 * (capacityKg / loadKg - 1) + 1e-9);
const roundTo = (v: number, step: number) => Math.round(v / step) * step;

export interface DemoTrainingInput {
  nowMs: number;
  days: number;
  offsetAt: OffsetResolver;
  dayBoundaryMin: number;
  weekStartsOn: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** Weigh-ins already seeded, oldest first: workouts record the latest one as body weight. */
  weights: { at: number; kg: number }[];
  /** Routine names in the app's language. */
  names: { upper: string; lower: string };
}

export function seedDemoTraining(db: AppDatabase, rng: Rng, input: DemoTrainingInput): number {
  const start = input.nowMs - input.days * DAY_MS;
  syncExerciseCatalog(db, start);
  let now = start;
  const deps: RepoDeps = {
    db,
    clock: { now: () => now, offsetAt: input.offsetAt },
    newId: () => rng.uuid(),
    bus: { emit: () => undefined, subscribe: () => () => undefined },
  };

  // Routines, as the user would set them up in the app.
  const routines = createRoutineRepo(deps);
  const routineIds: Record<'upper' | 'lower', string> = { upper: '', lower: '' };
  for (const [kind, name, lifts] of [
    ['upper', input.names.upper, UPPER],
    ['lower', input.names.lower, LOWER],
  ] as const) {
    const r = routines.create(name);
    routineIds[kind] = r.id;
    const all: (Lift | Timed)[] = kind === 'lower' ? [...lifts, PLANK] : [...lifts];
    for (const l of all) {
      const item = routines.addExercise(r.id, seededExerciseId(l.key));
      routines.updateItem(
        item.id,
        'repMin' in l
          ? { targetSets: l.sets, repMin: l.repMin, repMax: l.repMax }
          : { targetSets: l.sets },
      );
    }
  }

  const exercises = new Map<string, Exercise>();
  for (const l of [...UPPER, ...LOWER, PLANK]) {
    const ex = selectExercise(db, seededExerciseId(l.key));
    if (!ex) throw new Error(`Missing catalog exercise ${l.key}`);
    exercises.set(l.key, ex);
  }
  const bodyweightAt = (at: number) => {
    let kg: number | null = null;
    for (const w of input.weights) if (w.at <= at) kg = w.kg;
    return kg;
  };

  // Lifter state per lift.
  const firstBw = input.weights[0]?.kg ?? null;
  const state = new Map(
    [...UPPER, ...LOWER].map((l) => {
      const ex = exercises.get(l.key) as Exercise;
      const eff = effectiveLoadKg(ex.loadType, l.startKg, firstBw) ?? l.startKg;
      return [l.key, { loadKg: l.startKg, capacity: eff * (1 + l.startReps / 30) }];
    }),
  );
  let plankS = PLANK.startS;
  let count = 0;

  db.transaction((txRaw) => {
    const tx = txRaw as unknown as AppDatabase;
    for (let day = 0; day < input.days; day++) {
      const dayUtc = start + day * DAY_MS;
      const offset = input.offsetAt(dayUtc);
      const weekday = new Date(dayUtc + offset * MINUTE_MS).getUTCDay();
      const kind = SCHEDULE[weekday];
      if (!kind || rng.chance(SKIP_CHANCE)) continue;

      // ~17:30 local ± 45 min.
      const localMidnightUtc =
        Math.floor((dayUtc + offset * MINUTE_MS) / DAY_MS) * DAY_MS - offset * MINUTE_MS;
      const startedAt = localMidnightUtc + (17 * 60 + 30 + rng.int(-45, 45)) * MINUTE_MS;
      if (startedAt >= input.nowMs) continue;
      const tz = input.offsetAt(startedAt);
      const bw = bodyweightAt(startedAt);
      const workoutId = rng.uuid();
      let t = startedAt;
      const rows: (typeof setEntry.$inferInsert)[] = [];
      const items: (typeof workoutExercise.$inferInsert)[] = [];
      const add = (itemId: string, position: number, s: Partial<typeof setEntry.$inferInsert>) => {
        t += (SET_GAP_MIN + rng.int(0, 1)) * MINUTE_MS;
        rows.push({
          id: rng.uuid(),
          workoutExerciseId: itemId,
          position,
          setType: 'working',
          loadKg: null,
          reps: null,
          rir: null,
          rpe: null,
          durationS: null,
          distanceM: null,
          completedAt: t,
          notes: null,
          createdAt: t,
          updatedAt: t,
          deletedAt: null,
          ...s,
        });
      };

      const lifts = kind === 'upper' ? UPPER : LOWER;
      lifts.forEach((l, position) => {
        const ex = exercises.get(l.key) as Exercise;
        const st = state.get(l.key) as { loadKg: number; capacity: number };
        const itemId = rng.uuid();
        items.push({
          id: itemId,
          workoutId,
          exerciseId: ex.id,
          position,
          supersetGroup: null,
          targetSets: l.sets,
          repMin: l.repMin,
          repMax: l.repMax,
          restS: null,
          notes: null,
          createdAt: startedAt,
          updatedAt: startedAt,
          deletedAt: null,
        });
        const deloading = l.deload?.(day) ?? false;
        const loadKg = deloading ? deloadLoadKg(st.loadKg, 5) : st.loadKg;
        let n = 0;
        for (const [fraction, reps] of l.warmups ?? []) {
          add(itemId, n++, {
            setType: 'warmup',
            loadKg: Math.max(20, roundTo(loadKg * fraction, 2.5)),
            reps,
          });
        }
        const eff = effectiveLoadKg(ex.loadType, loadKg, bw) ?? loadKg;
        const can = epleyReps(st.capacity, eff);
        const done: { setType: SetType; loadKg: number; reps: number }[] = [];
        for (let k = 0; k < l.sets; k++) {
          // Later sets lose a rep now and then.
          const fatigue = k > 0 && rng.chance(0.35) ? 1 : 0;
          const reps = Math.max(1, Math.min(deloading ? l.repMin : l.repMax, can - fatigue));
          done.push({ setType: 'working', loadKg, reps });
          add(itemId, n++, {
            loadKg,
            reps,
            rir: k === l.sets - 1 ? Math.max(0, Math.min(3, can - reps)) : null,
          });
        }
        // Next time: the app's own rule decides the weight (deload weeks don't move it).
        if (!deloading) {
          const next = suggestProgression({
            exercise: ex,
            repMin: l.repMin,
            repMax: l.repMax,
            targetSets: l.sets,
            last: done.map((d) => ({
              ...d,
              rir: null,
              rpe: null,
              durationS: null,
              distanceM: null,
            })),
            increments: { upperKg: 2.5, lowerKg: 5 },
          });
          if (next?.kind === 'increase') st.loadKg = next.toKg;
        }
        // A plateau is flat (no noise), so the stall is real rather than an artefact.
        const g = l.gain(day);
        if (g > 0) st.capacity += Math.max(0, g + rng.normal(0, 0.15));
      });

      if (kind === 'lower') {
        const ex = exercises.get(PLANK.key) as Exercise;
        const itemId = rng.uuid();
        items.push({
          id: itemId,
          workoutId,
          exerciseId: ex.id,
          position: lifts.length,
          supersetGroup: null,
          targetSets: PLANK.sets,
          repMin: null,
          repMax: null,
          restS: null,
          notes: null,
          createdAt: startedAt,
          updatedAt: startedAt,
          deletedAt: null,
        });
        for (let k = 0; k < PLANK.sets; k++) {
          add(itemId, k, { durationS: Math.max(20, Math.round(plankS) - 5 * k) });
        }
        plankS += PLANK.gainS;
      }

      tx.insert(workout)
        .values({
          id: workoutId,
          routineId: routineIds[kind],
          title: input.names[kind],
          startedAt,
          endedAt: t + 5 * MINUTE_MS,
          tzOffsetMin: tz,
          dayKey: dayKeyFor(startedAt, tz, input.dayBoundaryMin),
          bodyweightKg: bw,
          notes: null,
          restStartedAt: null,
          restDurationS: null,
          createdAt: startedAt,
          updatedAt: t + 5 * MINUTE_MS,
          deletedAt: null,
        })
        .run();
      for (const it of items) tx.insert(workoutExercise).values(it).run();
      for (const r of rows) tx.insert(setEntry).values(r).run();
      count++;
    }
    rebuildDerived(tx, input.weekStartsOn);
  });
  now = input.nowMs;
  return count;
}
