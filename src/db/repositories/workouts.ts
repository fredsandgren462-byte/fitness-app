import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { defaultRestS, SET_LIMITS } from '@/domain/training/constants';
import { adjustRest, type RestTimer } from '@/domain/training/rest';
import { moveIndex, restsAfterSet, toggleSupersetWithPrevious } from '@/domain/training/supersets';
import { setPrs, type SetPr } from '@/domain/training/prs';
import { fieldsFor, isLoggable, SET_TYPES, type LoggedSet } from '@/domain/training/types';
import { dayKeyFor, type DayKey } from '@/domain/time/dayKey';
import {
  DERIVED_TABLES,
  exercisesOfWorkouts,
  refreshDerived,
  refreshExercise,
} from '../derived/training';
import { setEntry, workout, workoutExercise } from '../schema';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';
import { selectExercise } from './exercises';
import { NotFoundError, selectRoutine, selectRoutineItems } from './routines';
import { ensureSettings } from './settings';
import { selectLatestWeight } from './weights';

export interface Workout {
  id: string;
  routineId: string | null;
  /** Routine name when started (null = freestyle). */
  title: string | null;
  startedAt: number;
  /** null = in progress. */
  endedAt: number | null;
  tzOffsetMin: number;
  dayKey: DayKey;
  bodyweightKg: number | null;
  notes: string | null;
  rest: RestTimer | null;
}

export interface WorkoutExerciseItem {
  id: string;
  workoutId: string;
  exerciseId: string;
  position: number;
  supersetGroup: string | null;
  targetSets: number | null;
  repMin: number | null;
  repMax: number | null;
  restS: number | null;
  notes: string | null;
}

export interface SetEntry extends LoggedSet {
  id: string;
  workoutExerciseId: string;
  position: number;
  completedAt: number;
  notes: string | null;
}

export interface WorkoutDetail {
  workout: Workout;
  exercises: (WorkoutExerciseItem & { sets: SetEntry[] })[];
}

export interface WorkoutSummary {
  id: string;
  routineId: string | null;
  title: string | null;
  startedAt: number;
  endedAt: number;
  dayKey: DayKey;
  exerciseCount: number;
  setCount: number;
  /** Personal records broken in this workout. */
  prCount: number;
}

export interface PreviousSession {
  workoutId: string;
  startedAt: number;
  sets: LoggedSet[];
}

const L = SET_LIMITS;
const nullableNum = (min: number, max: number) => z.number().min(min).max(max).nullable();
export const setInputSchema = z.object({
  setType: z.enum(SET_TYPES).default('working'),
  loadKg: nullableNum(L.loadKg.min, L.loadKg.max).default(null),
  reps: z.number().int().min(L.reps.min).max(L.reps.max).nullable().default(null),
  rir: nullableNum(L.rir.min, L.rir.max).default(null),
  rpe: nullableNum(L.rpe.min, L.rpe.max).default(null),
  durationS: z.number().int().min(L.durationS.min).max(L.durationS.max).nullable().default(null),
  distanceM: nullableNum(L.distanceM.min, L.distanceM.max).default(null),
  notes: z.string().trim().max(500).nullable().default(null),
});
export type SetInput = z.input<typeof setInputSchema>;
type ValidSet = z.output<typeof setInputSchema>;

export class ActiveWorkoutExistsError extends Error {
  constructor(public readonly workoutId: string) {
    super(`A workout is already in progress: ${workoutId}`);
    this.name = 'ActiveWorkoutExistsError';
  }
}
export class InvalidSetError extends Error {
  constructor() {
    super('The set is missing a value its exercise needs.');
    this.name = 'InvalidSetError';
  }
}

type WorkoutRow = typeof workout.$inferSelect;
const toWorkout = (r: WorkoutRow): Workout => ({
  id: r.id,
  routineId: r.routineId,
  title: r.title,
  startedAt: r.startedAt,
  endedAt: r.endedAt,
  tzOffsetMin: r.tzOffsetMin,
  dayKey: r.dayKey as DayKey,
  bodyweightKg: r.bodyweightKg,
  notes: r.notes,
  rest:
    r.restStartedAt !== null && r.restDurationS !== null
      ? { startedAtMs: r.restStartedAt, durationS: r.restDurationS }
      : null,
});
const toItem = (r: typeof workoutExercise.$inferSelect): WorkoutExerciseItem => ({
  id: r.id,
  workoutId: r.workoutId,
  exerciseId: r.exerciseId,
  position: r.position,
  supersetGroup: r.supersetGroup,
  targetSets: r.targetSets,
  repMin: r.repMin,
  repMax: r.repMax,
  restS: r.restS,
  notes: r.notes,
});
const setTypeSchema = z.enum(SET_TYPES);
const toSet = (r: typeof setEntry.$inferSelect): SetEntry => ({
  id: r.id,
  workoutExerciseId: r.workoutExerciseId,
  position: r.position,
  setType: setTypeSchema.parse(r.setType),
  loadKg: r.loadKg,
  reps: r.reps,
  rir: r.rir,
  rpe: r.rpe,
  durationS: r.durationS,
  distanceM: r.distanceM,
  completedAt: r.completedAt,
  notes: r.notes,
});
const logged = (s: SetEntry): LoggedSet => ({
  setType: s.setType,
  loadKg: s.loadKg,
  reps: s.reps,
  durationS: s.durationS,
  distanceM: s.distanceM,
  rir: s.rir,
  rpe: s.rpe,
});

export function selectActiveWorkout(db: AppDatabase): Workout | null {
  const r = db
    .select()
    .from(workout)
    .where(and(isNull(workout.endedAt), isNull(workout.deletedAt)))
    .orderBy(desc(workout.startedAt))
    .limit(1)
    .get();
  return r ? toWorkout(r) : null;
}

export function selectWorkout(db: AppDatabase, id: string): Workout {
  const r = db.select().from(workout).where(eq(workout.id, id)).get();
  if (!r) throw new NotFoundError('workout', id);
  return toWorkout(r);
}

function selectItems(db: AppDatabase, workoutId: string): WorkoutExerciseItem[] {
  return db
    .select()
    .from(workoutExercise)
    .where(and(eq(workoutExercise.workoutId, workoutId), isNull(workoutExercise.deletedAt)))
    .orderBy(asc(workoutExercise.position), asc(workoutExercise.createdAt))
    .all()
    .map(toItem);
}

export function selectItem(db: AppDatabase, id: string): WorkoutExerciseItem {
  const r = db.select().from(workoutExercise).where(eq(workoutExercise.id, id)).get();
  if (!r) throw new NotFoundError('workout exercise', id);
  return toItem(r);
}

function selectSets(db: AppDatabase, itemIds: readonly string[]): SetEntry[] {
  if (itemIds.length === 0) return [];
  return db
    .select()
    .from(setEntry)
    .where(and(inArray(setEntry.workoutExerciseId, [...itemIds]), isNull(setEntry.deletedAt)))
    .orderBy(asc(setEntry.position), asc(setEntry.completedAt))
    .all()
    .map(toSet);
}

/**
 * Sets from the most recent earlier workout that has logged sets for this exercise
 * (routine or freestyle alike). `before` is the workout being logged or edited.
 */
export function selectPreviousSession(
  db: AppDatabase,
  exerciseId: string,
  before: { workoutId: string; startedAt: number },
): PreviousSession | null {
  const hit = db
    .select({ id: workout.id, startedAt: workout.startedAt })
    .from(setEntry)
    .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
    .innerJoin(workout, eq(workout.id, workoutExercise.workoutId))
    .where(
      and(
        eq(workoutExercise.exerciseId, exerciseId),
        isNull(setEntry.deletedAt),
        isNull(workoutExercise.deletedAt),
        isNull(workout.deletedAt),
        ne(workout.id, before.workoutId),
        lt(workout.startedAt, before.startedAt),
      ),
    )
    .orderBy(desc(workout.startedAt))
    .limit(1)
    .get();
  if (!hit) return null;
  const items = selectItems(db, hit.id).filter((i) => i.exerciseId === exerciseId);
  const sets = selectSets(
    db,
    items.map((i) => i.id),
  );
  const order = new Map(items.map((i, k) => [i.id, k]));
  sets.sort(
    (a, b) => (order.get(a.workoutExerciseId) ?? 0) - (order.get(b.workoutExerciseId) ?? 0),
  );
  return { workoutId: hit.id, startedAt: hit.startedAt, sets: sets.map(logged) };
}

/** Keeps only the fields the exercise's load type uses. */
function shape(loadType: Parameters<typeof fieldsFor>[0], v: ValidSet): ValidSet {
  const f = fieldsFor(loadType);
  return {
    ...v,
    loadKg: f.load ? v.loadKg : null,
    reps: f.reps ? v.reps : null,
    durationS: f.duration ? v.durationS : null,
    distanceM: f.distance ? v.distanceM : null,
  };
}

function writeItemOrder(
  tx: AppDatabase,
  items: WorkoutExerciseItem[],
  groups: (string | null)[],
  now: number,
) {
  items.forEach((item, i) => {
    const group = groups[i] ?? null;
    if (item.position !== i || item.supersetGroup !== group) {
      tx.update(workoutExercise)
        .set({ position: i, supersetGroup: group, updatedAt: now })
        .where(eq(workoutExercise.id, item.id))
        .run();
    }
  });
}

export function createWorkoutRepo(deps: RepoDeps) {
  const { db } = deps;
  const ALL = ['workout', 'workout_exercise', 'set_entry', ...DERIVED_TABLES] as const;

  /** Keeps stats, records and weekly volume in step with the logged sets (same transaction). */
  const refresh = (
    tx: AppDatabase,
    exerciseIds: readonly string[],
    workoutIds: readonly string[],
  ) => refreshDerived(tx, { exerciseIds, workoutIds }, ensureSettings(tx, deps).weekStartsOn);
  const refreshItem = (tx: AppDatabase, itemId: string) => {
    const item = selectItem(tx, itemId);
    refresh(tx, [item.exerciseId], [item.workoutId]);
  };
  const refreshWorkout = (tx: AppDatabase, workoutId: string) =>
    refresh(tx, exercisesOfWorkouts(tx, [workoutId]), [workoutId]);

  const setRest = (tx: AppDatabase, workoutId: string, rest: RestTimer | null) =>
    tx
      .update(workout)
      .set({
        restStartedAt: rest?.startedAtMs ?? null,
        restDurationS: rest?.durationS ?? null,
        updatedAt: deps.clock.now(),
      })
      .where(eq(workout.id, workoutId))
      .run();

  const setDeleted = (
    table: typeof workout | typeof workoutExercise | typeof setEntry,
    id: string,
    deletedAt: number | null,
  ): void =>
    writeTx(deps, ALL, (tx) => {
      tx.update(table)
        .set({ deletedAt, updatedAt: deps.clock.now() })
        .where(eq(table.id, id))
        .run();
      if (table === workout) refreshWorkout(tx, id);
      else if (table === workoutExercise) refreshItem(tx, id);
      else {
        const row = tx.select().from(setEntry).where(eq(setEntry.id, id)).get();
        if (row) refreshItem(tx, row.workoutExerciseId);
      }
    });

  return {
    active: (): Workout | null => selectActiveWorkout(db),
    get: (id: string): Workout | null => {
      const r = db
        .select()
        .from(workout)
        .where(and(eq(workout.id, id), isNull(workout.deletedAt)))
        .get();
      return r ? toWorkout(r) : null;
    },
    detail: (id: string): WorkoutDetail | null => {
      const r = db
        .select()
        .from(workout)
        .where(and(eq(workout.id, id), isNull(workout.deletedAt)))
        .get();
      if (!r) return null;
      const items = selectItems(db, id);
      const sets = selectSets(
        db,
        items.map((i) => i.id),
      );
      return {
        workout: toWorkout(r),
        exercises: items.map((i) => ({
          ...i,
          sets: sets.filter((s) => s.workoutExerciseId === i.id),
        })),
      };
    },

    /** Starts a workout, from a routine (its exercises, sets, reps and rest are copied) or empty. */
    start: (opts: { routineId?: string | null } = {}): Workout =>
      writeTx(deps, ALL, (tx) => {
        const active = selectActiveWorkout(tx);
        if (active) throw new ActiveWorkoutExistsError(active.id);
        const routine = opts.routineId ? selectRoutine(tx, opts.routineId) : null;
        if (opts.routineId && !routine) throw new NotFoundError('routine', opts.routineId);
        const s = ensureSettings(tx, deps);
        const now = deps.clock.now();
        const offset = deps.clock.offsetAt(now);
        const id = deps.newId();
        tx.insert(workout)
          .values({
            id,
            routineId: routine?.id ?? null,
            title: routine?.name ?? null,
            startedAt: now,
            endedAt: null,
            tzOffsetMin: offset,
            dayKey: dayKeyFor(now, offset, s.dayBoundaryMin),
            bodyweightKg: selectLatestWeight(tx)?.weightKg ?? null,
            notes: null,
            restStartedAt: null,
            restDurationS: null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          })
          .run();
        if (routine) {
          selectRoutineItems(tx, routine.id).forEach((item, position) => {
            tx.insert(workoutExercise)
              .values({
                id: deps.newId(),
                workoutId: id,
                exerciseId: item.exerciseId,
                position,
                supersetGroup: item.supersetGroup,
                targetSets: item.targetSets,
                repMin: item.repMin,
                repMax: item.repMax,
                restS: item.restS,
                notes: item.notes,
                createdAt: now,
                updatedAt: now,
                deletedAt: null,
              })
              .run();
          });
        }
        return selectWorkout(tx, id);
      }),

    addExercise: (workoutId: string, exerciseId: string): WorkoutExerciseItem =>
      writeTx(deps, ALL, (tx) => {
        selectWorkout(tx, workoutId);
        if (!selectExercise(tx, exerciseId)) throw new NotFoundError('exercise', exerciseId);
        const now = deps.clock.now();
        const item: WorkoutExerciseItem = {
          id: deps.newId(),
          workoutId,
          exerciseId,
          position: selectItems(tx, workoutId).length,
          supersetGroup: null,
          targetSets: null,
          repMin: null,
          repMax: null,
          restS: null,
          notes: null,
        };
        tx.insert(workoutExercise)
          .values({ ...item, createdAt: now, updatedAt: now, deletedAt: null })
          .run();
        return item;
      }),
    updateExercise: (
      itemId: string,
      patch: { notes?: string | null; targetSets?: number | null },
    ): void =>
      writeTx(deps, ALL, (tx) => {
        selectItem(tx, itemId);
        const v = z
          .object({
            notes: z.string().trim().max(1000).nullable(),
            targetSets: z.number().int().min(1).max(20).nullable(),
          })
          .partial()
          .parse(patch);
        tx.update(workoutExercise)
          .set({
            ...(v.notes !== undefined ? { notes: v.notes || null } : {}),
            ...(v.targetSets !== undefined ? { targetSets: v.targetSets } : {}),
            updatedAt: deps.clock.now(),
          })
          .where(eq(workoutExercise.id, itemId))
          .run();
      }),
    removeExercise: (itemId: string): void => setDeleted(workoutExercise, itemId, deps.clock.now()),
    restoreExercise: (itemId: string): void => setDeleted(workoutExercise, itemId, null),
    moveExercise: (itemId: string, dir: -1 | 1): void =>
      writeTx(deps, ALL, (tx) => {
        const item = selectItem(tx, itemId);
        const items = selectItems(tx, item.workoutId);
        const order = moveIndex(
          items.length,
          items.findIndex((i) => i.id === itemId),
          dir,
        ).map((i) => items[i] as WorkoutExerciseItem);
        writeItemOrder(
          tx,
          order,
          order.map((i) => i.supersetGroup),
          deps.clock.now(),
        );
      }),
    setSupersetWithPrevious: (itemId: string, on: boolean): void =>
      writeTx(deps, ALL, (tx) => {
        const item = selectItem(tx, itemId);
        const items = selectItems(tx, item.workoutId);
        const index = items.findIndex((i) => i.id === itemId);
        writeItemOrder(
          tx,
          items,
          toggleSupersetWithPrevious(items, index, on, deps.newId()),
          deps.clock.now(),
        );
      }),

    /**
     * Logs a completed set. In a workout in progress this also starts the rest timer (unless the
     * next exercise of a superset follows) and cancels a timer that was still running.
     */
    logSet: (
      itemId: string,
      input: SetInput,
    ): { set: SetEntry; rest: RestTimer | null; prs: SetPr[] } =>
      writeTx(deps, ALL, (tx) => {
        const item = selectItem(tx, itemId);
        const w = selectWorkout(tx, item.workoutId);
        const ex = selectExercise(tx, item.exerciseId);
        if (!ex) throw new NotFoundError('exercise', item.exerciseId);
        const v = shape(ex.loadType, setInputSchema.parse(input));
        if (!isLoggable(ex.loadType, v)) throw new InvalidSetError();
        const now = deps.clock.now();
        const position = selectSets(tx, [itemId]).length;
        const id = deps.newId();
        tx.insert(setEntry)
          .values({
            id,
            workoutExerciseId: itemId,
            position,
            ...v,
            completedAt: now,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          })
          .run();

        let rest: RestTimer | null = null;
        if (w.endedAt === null) {
          const items = selectItems(tx, w.id);
          const index = items.findIndex((i) => i.id === itemId);
          if (restsAfterSet(items, index)) {
            const seconds =
              item.restS ?? ex.defaultRestS ?? defaultRestS(ex.pattern, ensureSettings(tx, deps));
            rest = seconds > 0 ? { startedAtMs: now, durationS: seconds } : null;
          }
          setRest(tx, w.id, rest);
        }

        // Records are celebrated live only; editing an old workout just updates the record list.
        const sessions = refreshExercise(tx, ex.id);
        refresh(tx, [], [w.id]);
        let prs: SetPr[] = [];
        if (w.endedAt === null) {
          const today = sessions.find((s) => s.workoutId === w.id);
          const newSet = today?.sets.find((s) => s.id === id);
          if (today && newSet) {
            prs = setPrs(
              ex.loadType,
              sessions.filter((s) => s.workoutId !== w.id && s.startedAt < w.startedAt),
              {
                bodyweightKg: w.bodyweightKg,
                before: today.sets.filter((s) => s.id !== id),
                set: newSet,
              },
            );
          }
        }
        return {
          prs,
          set: toSet(
            tx
              .select()
              .from(setEntry)
              .where(eq(setEntry.id, id))
              .get() as typeof setEntry.$inferSelect,
          ),
          rest,
        };
      }),
    updateSet: (setId: string, patch: SetInput): SetEntry =>
      writeTx(deps, ALL, (tx) => {
        const row = tx.select().from(setEntry).where(eq(setEntry.id, setId)).get();
        if (!row) throw new NotFoundError('set', setId);
        const item = selectItem(tx, row.workoutExerciseId);
        const ex = selectExercise(tx, item.exerciseId);
        if (!ex) throw new NotFoundError('exercise', item.exerciseId);
        const current = toSet(row);
        const merged = setInputSchema.parse({
          setType: current.setType,
          loadKg: current.loadKg,
          reps: current.reps,
          rir: current.rir,
          rpe: current.rpe,
          durationS: current.durationS,
          distanceM: current.distanceM,
          notes: current.notes,
          ...patch,
        });
        const v = shape(ex.loadType, merged);
        if (!isLoggable(ex.loadType, v)) throw new InvalidSetError();
        tx.update(setEntry)
          .set({ ...v, updatedAt: deps.clock.now() })
          .where(eq(setEntry.id, setId))
          .run();
        refresh(tx, [item.exerciseId], [item.workoutId]);
        return { ...current, ...v };
      }),
    removeSet: (setId: string): void => setDeleted(setEntry, setId, deps.clock.now()),
    restoreSet: (setId: string): void => setDeleted(setEntry, setId, null),

    adjustRest: (workoutId: string, deltaS: number): RestTimer | null =>
      writeTx(deps, ['workout'], (tx) => {
        const w = selectWorkout(tx, workoutId);
        if (!w.rest) return null;
        const next = adjustRest(w.rest, deltaS, deps.clock.now());
        setRest(tx, workoutId, next);
        return next;
      }),
    clearRest: (workoutId: string): void =>
      writeTx(deps, ['workout'], (tx) => {
        setRest(tx, workoutId, null);
      }),

    /** Ends the workout. One with no logged sets is discarded instead (it can be restored). */
    finish: (workoutId: string): { discarded: boolean } =>
      writeTx(deps, ALL, (tx) => {
        const items = selectItems(tx, workoutId);
        const now = deps.clock.now();
        const hasSets =
          selectSets(
            tx,
            items.map((i) => i.id),
          ).length > 0;
        tx.update(workout)
          .set(
            hasSets
              ? { endedAt: now, restStartedAt: null, restDurationS: null, updatedAt: now }
              : { deletedAt: now, restStartedAt: null, restDurationS: null, updatedAt: now },
          )
          .where(eq(workout.id, workoutId))
          .run();
        if (!hasSets) refreshWorkout(tx, workoutId);
        return { discarded: !hasSets };
      }),
    /** Undo for finish: back to in progress (only if no other workout is). */
    reopen: (workoutId: string): void =>
      writeTx(deps, ALL, (tx) => {
        const active = selectActiveWorkout(tx);
        if (active && active.id !== workoutId) throw new ActiveWorkoutExistsError(active.id);
        tx.update(workout)
          .set({ endedAt: null, deletedAt: null, updatedAt: deps.clock.now() })
          .where(eq(workout.id, workoutId))
          .run();
        refreshWorkout(tx, workoutId);
      }),
    remove: (workoutId: string): void => setDeleted(workout, workoutId, deps.clock.now()),
    restore: (workoutId: string): void => setDeleted(workout, workoutId, null),

    /** Finished workouts, newest first. */
    history: (): WorkoutSummary[] =>
      db
        .select({
          id: workout.id,
          routineId: workout.routineId,
          title: workout.title,
          startedAt: workout.startedAt,
          endedAt: workout.endedAt,
          dayKey: workout.dayKey,
          // Correlated subqueries; the outer table is named explicitly to avoid ambiguity.
          exerciseCount: sql<number>`(select count(*) from workout_exercise we where we.workout_id = "workout"."id" and we.deleted_at is null)`,
          setCount: sql<number>`(select count(*) from set_entry s join workout_exercise we on we.id = s.workout_exercise_id where we.workout_id = "workout"."id" and we.deleted_at is null and s.deleted_at is null)`,
          prCount: sql<number>`(select count(*) from personal_record pr where pr.workout_id = "workout"."id")`,
        })
        .from(workout)
        .where(and(isNull(workout.deletedAt), isNotNull(workout.endedAt)))
        .orderBy(desc(workout.startedAt))
        .all()
        .map((r) => ({ ...r, endedAt: r.endedAt as number, dayKey: r.dayKey as DayKey })),

    /**
     * Sets from the most recent earlier workout that has logged sets for this exercise
     * (routine or freestyle alike). `before` is the workout being logged or edited.
     */
    previousSession: (
      exerciseId: string,
      before: { workoutId: string; startedAt: number },
    ): PreviousSession | null => selectPreviousSession(db, exerciseId, before),
  };
}
