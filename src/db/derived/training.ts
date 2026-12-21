import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { detectPrs, type PrSession, type PrSet } from '@/domain/training/prs';
import { sessionStat } from '@/domain/training/stats';
import { hardSetsByMuscle } from '@/domain/training/volume';
import {
  LOAD_TYPES,
  MUSCLES,
  SET_TYPES,
  type LoadType,
  type Muscle,
  type MuscleRole,
} from '@/domain/training/types';
import { addDays, weekStartOf, type DayKey, type IsoWeekday } from '@/domain/time/dayKey';
import type { TableName } from '../bus';
import {
  derivedState,
  exercise,
  exerciseMuscle,
  exerciseSessionStat,
  muscleWeekVolume,
  personalRecord,
  setEntry,
  workout,
  workoutExercise,
} from '../schema';
import type { AppDatabase } from '../types';

/**
 * Bump when a derivation rule changes (e1RM formula, hard-set rule, PR kinds…): every database
 * rebuilds its caches once on the next launch.
 */
export const DERIVED_VERSION = 1;
const STATE_NAME = 'training';

/** Tables a write that touches logged sets must announce, so progress screens refresh. */
export const DERIVED_TABLES = [
  'exercise_session_stat',
  'personal_record',
  'muscle_week_volume',
] as const satisfies readonly TableName[];

const setTypeSchema = z.enum(SET_TYPES);
const loadTypeSchema = z.enum(LOAD_TYPES);
const muscleSchema = z.enum(MUSCLES);
const roleSchema = z.enum(['primary', 'secondary']);

/** Live logged sets with their workout, oldest workout first. Soft-deleted rows at any level drop out. */
function liveSets(tx: AppDatabase, where: ReturnType<typeof and>) {
  return tx
    .select({
      set: setEntry,
      exerciseId: workoutExercise.exerciseId,
      itemPosition: workoutExercise.position,
      workoutId: workout.id,
      startedAt: workout.startedAt,
      dayKey: workout.dayKey,
      bodyweightKg: workout.bodyweightKg,
    })
    .from(setEntry)
    .innerJoin(workoutExercise, eq(workoutExercise.id, setEntry.workoutExerciseId))
    .innerJoin(workout, eq(workout.id, workoutExercise.workoutId))
    .where(
      and(
        isNull(setEntry.deletedAt),
        isNull(workoutExercise.deletedAt),
        isNull(workout.deletedAt),
        where,
      ),
    )
    .orderBy(
      asc(workout.startedAt),
      asc(workout.id),
      asc(workoutExercise.position),
      asc(setEntry.position),
      asc(setEntry.completedAt),
    )
    .all();
}

export interface ExerciseSession extends PrSession {
  dayKey: DayKey;
}

/** Every session of one exercise (sets of the same exercise in one workout are one session). */
export function selectExerciseSessions(tx: AppDatabase, exerciseId: string): ExerciseSession[] {
  const out: (ExerciseSession & { sets: PrSet[] })[] = [];
  for (const r of liveSets(tx, and(eq(workoutExercise.exerciseId, exerciseId)))) {
    let current = out[out.length - 1];
    if (current?.workoutId !== r.workoutId) {
      current = {
        workoutId: r.workoutId,
        startedAt: r.startedAt,
        dayKey: r.dayKey as DayKey,
        bodyweightKg: r.bodyweightKg,
        sets: [],
      };
      out.push(current);
    }
    current.sets.push({
      id: r.set.id,
      completedAt: r.set.completedAt,
      setType: setTypeSchema.parse(r.set.setType),
      loadKg: r.set.loadKg,
      reps: r.set.reps,
      durationS: r.set.durationS,
      distanceM: r.set.distanceM,
      rir: r.set.rir,
      rpe: r.set.rpe,
    });
  }
  return out;
}

function selectLoadType(tx: AppDatabase, exerciseId: string): LoadType | null {
  const r = tx
    .select({ loadType: exercise.loadType })
    .from(exercise)
    .where(eq(exercise.id, exerciseId))
    .get();
  return r ? loadTypeSchema.parse(r.loadType) : null;
}

/**
 * Recomputes the per-session stats and the records of one exercise from its full history.
 * Returns the sessions it read, so a caller can reuse them.
 */
export function refreshExercise(tx: AppDatabase, exerciseId: string): ExerciseSession[] {
  tx.delete(exerciseSessionStat).where(eq(exerciseSessionStat.exerciseId, exerciseId)).run();
  tx.delete(personalRecord).where(eq(personalRecord.exerciseId, exerciseId)).run();
  const loadType = selectLoadType(tx, exerciseId);
  if (!loadType) return [];
  const sessions = selectExerciseSessions(tx, exerciseId);
  for (const s of sessions) {
    const st = sessionStat(loadType, s.sets, s.bodyweightKg);
    tx.insert(exerciseSessionStat)
      .values({
        workoutId: s.workoutId,
        exerciseId,
        dayKey: s.dayKey,
        startedAt: s.startedAt,
        ...st,
      })
      .run();
  }
  for (const e of detectPrs(loadType, sessions)) {
    tx.insert(personalRecord)
      .values({
        id: `${e.workoutId}:${exerciseId}:${e.kind}`,
        exerciseId,
        workoutId: e.workoutId,
        setEntryId: e.setId,
        kind: e.kind,
        value: e.value,
        previousValue: e.previous,
        loadKg: e.loadKg,
        reps: e.reps,
        achievedAt: e.achievedAt,
      })
      .run();
  }
  return sessions;
}

function selectMuscles(
  tx: AppDatabase,
  exerciseIds: readonly string[],
): Map<string, { muscle: Muscle; role: MuscleRole }[]> {
  const out = new Map<string, { muscle: Muscle; role: MuscleRole }[]>();
  if (exerciseIds.length === 0) return out;
  const rows = tx
    .select({
      exerciseId: exerciseMuscle.exerciseId,
      muscle: exerciseMuscle.muscle,
      role: exerciseMuscle.role,
    })
    .from(exerciseMuscle)
    .where(
      and(isNull(exerciseMuscle.deletedAt), inArray(exerciseMuscle.exerciseId, [...exerciseIds])),
    )
    .all();
  for (const r of rows) {
    const list = out.get(r.exerciseId) ?? [];
    list.push({ muscle: muscleSchema.parse(r.muscle), role: roleSchema.parse(r.role) });
    out.set(r.exerciseId, list);
  }
  return out;
}

/**
 * Recomputes weekly hard sets per muscle. `weekKeys` limits the work to those weeks; null
 * rebuilds every week.
 */
export function refreshWeeks(
  tx: AppDatabase,
  weekKeys: readonly DayKey[] | null,
  weekStartsOn: IsoWeekday,
): void {
  let where: ReturnType<typeof and> = undefined;
  if (weekKeys === null) {
    tx.delete(muscleWeekVolume).run();
  } else {
    const weeks = [...new Set(weekKeys)];
    if (weeks.length === 0) return;
    tx.delete(muscleWeekVolume).where(inArray(muscleWeekVolume.weekKey, weeks)).run();
    where = and(
      inArray(
        workout.dayKey,
        weeks.flatMap((w) => [0, 1, 2, 3, 4, 5, 6].map((d) => addDays(w, d))),
      ),
    );
  }
  const rows = liveSets(tx, where);
  // week → exercise → sets
  const byWeek = new Map<
    DayKey,
    Map<string, { setType: string; rir: number | null; rpe: number | null }[]>
  >();
  for (const r of rows) {
    const week = weekStartOf(r.dayKey as DayKey, weekStartsOn);
    const byExercise = byWeek.get(week) ?? new Map();
    byWeek.set(week, byExercise);
    const list = byExercise.get(r.exerciseId) ?? [];
    list.push({ setType: r.set.setType, rir: r.set.rir, rpe: r.set.rpe });
    byExercise.set(r.exerciseId, list);
  }
  const muscles = selectMuscles(tx, [...new Set(rows.map((r) => r.exerciseId))]);
  for (const [week, byExercise] of byWeek) {
    const totals = hardSetsByMuscle(
      [...byExercise].map(([exerciseId, sets]) => ({
        sets: sets.map((s) => ({ ...s, setType: setTypeSchema.parse(s.setType) })),
        muscles: muscles.get(exerciseId) ?? [],
      })),
    );
    for (const [muscle, hardSets] of Object.entries(totals)) {
      if (hardSets > 0)
        tx.insert(muscleWeekVolume).values({ weekKey: week, muscle, hardSets }).run();
    }
  }
}

/** Weeks the given workouts fall in (deleted workouts included: their sets just left a week). */
export function weeksOfWorkouts(
  tx: AppDatabase,
  workoutIds: readonly string[],
  weekStartsOn: IsoWeekday,
): DayKey[] {
  if (workoutIds.length === 0) return [];
  return tx
    .select({ dayKey: workout.dayKey })
    .from(workout)
    .where(inArray(workout.id, [...new Set(workoutIds)]))
    .all()
    .map((r) => weekStartOf(r.dayKey as DayKey, weekStartsOn));
}

/** Weeks in which an exercise has live sets (for a change to its muscles). */
export function weeksOfExercise(
  tx: AppDatabase,
  exerciseId: string,
  weekStartsOn: IsoWeekday,
): DayKey[] {
  return [
    ...new Set(
      liveSets(tx, and(eq(workoutExercise.exerciseId, exerciseId))).map((r) =>
        weekStartOf(r.dayKey as DayKey, weekStartsOn),
      ),
    ),
  ];
}

/** Exercise ids used in these workouts (deleted items included). */
export function exercisesOfWorkouts(tx: AppDatabase, workoutIds: readonly string[]): string[] {
  if (workoutIds.length === 0) return [];
  return [
    ...new Set(
      tx
        .select({ exerciseId: workoutExercise.exerciseId })
        .from(workoutExercise)
        .where(inArray(workoutExercise.workoutId, [...workoutIds]))
        .all()
        .map((r) => r.exerciseId),
    ),
  ];
}

/** Incremental refresh after a write to sets, workout items or workouts. */
export function refreshDerived(
  tx: AppDatabase,
  change: { exerciseIds: readonly string[]; workoutIds: readonly string[] },
  weekStartsOn: IsoWeekday,
): void {
  for (const id of new Set(change.exerciseIds)) refreshExercise(tx, id);
  refreshWeeks(tx, weeksOfWorkouts(tx, change.workoutIds, weekStartsOn), weekStartsOn);
}

/** Throws everything away and recomputes it from the logged sets. */
export function rebuildDerived(tx: AppDatabase, weekStartsOn: IsoWeekday): void {
  tx.delete(exerciseSessionStat).run();
  tx.delete(personalRecord).run();
  const ids = tx
    .selectDistinct({ id: workoutExercise.exerciseId })
    .from(workoutExercise)
    .all()
    .map((r) => r.id);
  for (const id of ids) refreshExercise(tx, id);
  refreshWeeks(tx, null, weekStartsOn);
  tx.insert(derivedState)
    .values({ name: STATE_NAME, version: DERIVED_VERSION })
    .onConflictDoUpdate({ target: derivedState.name, set: { version: DERIVED_VERSION } })
    .run();
}

/** True when the caches were built with older rules (or never, e.g. right after migration 0002). */
export function derivedIsStale(db: AppDatabase): boolean {
  const r = db
    .select({ version: derivedState.version })
    .from(derivedState)
    .where(eq(derivedState.name, STATE_NAME))
    .get();
  return r?.version !== DERIVED_VERSION;
}
