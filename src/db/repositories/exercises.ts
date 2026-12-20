import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  BODY_REGIONS,
  EQUIPMENT,
  LOAD_TYPES,
  MOVEMENT_PATTERNS,
  MUSCLES,
  type BodyRegion,
  type Equipment,
  type LoadType,
  type MovementPattern,
  type Muscle,
  type MuscleRole,
} from '@/domain/training/types';
import {
  DERIVED_TABLES,
  refreshExercise,
  refreshWeeks,
  weeksOfExercise,
} from '../derived/training';
import { exercise, exerciseMuscle, workout, workoutExercise } from '../schema';
import { EXERCISE_CATALOG, seededExerciseId } from '../seed/exerciseCatalog';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';
import { ensureSettings } from './settings';

export interface Exercise {
  id: string;
  /** Library key (name comes from i18n), or null for your own exercises. */
  seedKey: string | null;
  /** Your own exercises only. */
  name: string | null;
  equipment: Equipment;
  pattern: MovementPattern;
  loadType: LoadType;
  region: BodyRegion;
  defaultRestS: number | null;
  incrementKg: number | null;
  isCustom: boolean;
  muscles: { muscle: Muscle; role: MuscleRole }[];
  deleted: boolean;
}

export const customExerciseSchema = z.object({
  name: z.string().trim().min(1).max(80),
  equipment: z.enum(EQUIPMENT),
  pattern: z.enum(MOVEMENT_PATTERNS),
  loadType: z.enum(LOAD_TYPES),
  region: z.enum(BODY_REGIONS),
  primary: z.array(z.enum(MUSCLES)).max(6),
  secondary: z.array(z.enum(MUSCLES)).max(8),
});
export type CustomExerciseInput = z.input<typeof customExerciseSchema>;

const rowSchema = z.object({
  id: z.string(),
  seedKey: z.string().nullable(),
  name: z.string().nullable(),
  equipment: z.enum(EQUIPMENT),
  movementPattern: z.enum(MOVEMENT_PATTERNS),
  loadType: z.enum(LOAD_TYPES),
  bodyRegion: z.enum(BODY_REGIONS),
  defaultRestS: z.number().nullable(),
  incrementKg: z.number().nullable(),
  isCustom: z.boolean(),
  deletedAt: z.number().nullable(),
});
const muscleRowSchema = z.object({
  exerciseId: z.string(),
  muscle: z.enum(MUSCLES),
  role: z.enum(['primary', 'secondary']),
});

function load(db: AppDatabase, where?: ReturnType<typeof and>): Exercise[] {
  const rows = db
    .select()
    .from(exercise)
    .where(where)
    .all()
    .map((r) => rowSchema.parse(r));
  if (rows.length === 0) return [];
  const muscles = db
    .select()
    .from(exerciseMuscle)
    .where(
      and(
        isNull(exerciseMuscle.deletedAt),
        rows.length < 500
          ? inArray(
              exerciseMuscle.exerciseId,
              rows.map((r) => r.id),
            )
          : undefined,
      ),
    )
    .all()
    .map((m) => muscleRowSchema.parse(m));
  const byExercise = new Map<string, Exercise['muscles']>();
  for (const m of muscles) {
    const list = byExercise.get(m.exerciseId) ?? [];
    list.push({ muscle: m.muscle, role: m.role });
    byExercise.set(m.exerciseId, list);
  }
  return rows.map((r) => ({
    id: r.id,
    seedKey: r.seedKey,
    name: r.name,
    equipment: r.equipment,
    pattern: r.movementPattern,
    loadType: r.loadType,
    region: r.bodyRegion,
    defaultRestS: r.defaultRestS,
    incrementKg: r.incrementKg,
    isCustom: r.isCustom,
    muscles: byExercise.get(r.id) ?? [],
    deleted: r.deletedAt !== null,
  }));
}

export function selectExercise(db: AppDatabase, id: string): Exercise | null {
  return load(db, and(eq(exercise.id, id)))[0] ?? null;
}

/**
 * Adds library exercises that are missing (new install, or a new app version with more exercises).
 * Idempotent and cheap when everything is present.
 */
export function syncExerciseCatalog(db: AppDatabase, now: number): number {
  const present = db
    .select({ n: sql<number>`count(*)` })
    .from(exercise)
    .where(sql`${exercise.seedKey} is not null`)
    .get();
  if ((present?.n ?? 0) >= EXERCISE_CATALOG.length) return 0;
  let added = 0;
  db.transaction((tx) => {
    for (const e of EXERCISE_CATALOG) {
      const id = seededExerciseId(e.key);
      const result = tx
        .insert(exercise)
        .values({
          id,
          seedKey: e.key,
          name: null,
          equipment: e.equipment,
          movementPattern: e.pattern,
          loadType: e.loadType,
          bodyRegion: e.region,
          defaultRestS: null,
          incrementKg: null,
          isCustom: false,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        })
        .onConflictDoNothing()
        .run() as { changes?: number };
      if (result.changes === 0) continue;
      added++;
      const muscles = [
        ...e.primary.map((muscle) => ({ muscle, role: 'primary' as const })),
        ...e.secondary.map((muscle) => ({ muscle, role: 'secondary' as const })),
      ];
      for (const m of muscles) {
        tx.insert(exerciseMuscle)
          .values({
            id: `${id}_${m.muscle}`,
            exerciseId: id,
            muscle: m.muscle,
            role: m.role,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          })
          .onConflictDoNothing()
          .run();
      }
    }
  });
  return added;
}

function writeMuscles(
  tx: AppDatabase,
  deps: Pick<RepoDeps, 'newId'>,
  exerciseId: string,
  input: { primary: Muscle[]; secondary: Muscle[] },
  now: number,
) {
  tx.update(exerciseMuscle)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(exerciseMuscle.exerciseId, exerciseId), isNull(exerciseMuscle.deletedAt)))
    .run();
  const primary = new Set(input.primary);
  const rows = [
    ...[...primary].map((muscle) => ({ muscle, role: 'primary' })),
    ...[...new Set(input.secondary)]
      .filter((m) => !primary.has(m))
      .map((muscle) => ({ muscle, role: 'secondary' })),
  ];
  for (const r of rows) {
    tx.insert(exerciseMuscle)
      .values({
        id: deps.newId(),
        exerciseId,
        ...r,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      })
      .run();
  }
}

export class NotCustomExerciseError extends Error {
  constructor(id: string) {
    super(`Library exercises cannot be changed: ${id}`);
    this.name = 'NotCustomExerciseError';
  }
}

export function createExerciseRepo(deps: RepoDeps) {
  const { db } = deps;
  const tables = ['exercise', 'exercise_muscle'] as const;
  const requireCustom = (tx: AppDatabase, id: string) => {
    const ex = selectExercise(tx, id);
    if (!ex?.isCustom) throw new NotCustomExerciseError(id);
    return ex;
  };
  const setDeleted = (id: string, deletedAt: number | null) =>
    writeTx(deps, tables, (tx) => {
      requireCustom(tx, id);
      tx.update(exercise)
        .set({ deletedAt, updatedAt: deps.clock.now() })
        .where(eq(exercise.id, id))
        .run();
    });

  return {
    /** Every exercise you can pick (library + your own), not deleted. */
    list: (): Exercise[] => load(db, and(isNull(exercise.deletedAt))),
    /** Includes deleted exercises, so history can still name them. */
    get: (id: string): Exercise | null => selectExercise(db, id),
    getMany: (ids: readonly string[]): Map<string, Exercise> =>
      new Map(
        (ids.length === 0 ? [] : load(db, and(inArray(exercise.id, [...new Set(ids)])))).map(
          (e) => [e.id, e],
        ),
      ),
    syncCatalog: (): number => {
      const added = syncExerciseCatalog(db, deps.clock.now());
      if (added > 0) deps.bus.emit(tables);
      return added;
    },
    createCustom: (input: CustomExerciseInput): Exercise =>
      writeTx(deps, tables, (tx) => {
        const v = customExerciseSchema.parse(input);
        const now = deps.clock.now();
        const id = deps.newId();
        tx.insert(exercise)
          .values({
            id,
            seedKey: null,
            name: v.name,
            equipment: v.equipment,
            movementPattern: v.pattern,
            loadType: v.loadType,
            bodyRegion: v.region,
            defaultRestS: null,
            incrementKg: null,
            isCustom: true,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          })
          .run();
        writeMuscles(tx, deps, id, v, now);
        return selectExercise(tx, id) as Exercise;
      }),
    /** A change of load type or muscles also recomputes that exercise's stats and volume. */
    updateCustom: (id: string, input: CustomExerciseInput): Exercise =>
      writeTx(deps, [...tables, ...DERIVED_TABLES], (tx) => {
        requireCustom(tx, id);
        const v = customExerciseSchema.parse(input);
        const now = deps.clock.now();
        tx.update(exercise)
          .set({
            name: v.name,
            equipment: v.equipment,
            movementPattern: v.pattern,
            loadType: v.loadType,
            bodyRegion: v.region,
            updatedAt: now,
          })
          .where(eq(exercise.id, id))
          .run();
        writeMuscles(tx, deps, id, v, now);
        const { weekStartsOn } = ensureSettings(tx, deps);
        refreshExercise(tx, id);
        refreshWeeks(tx, weeksOfExercise(tx, id, weekStartsOn), weekStartsOn);
        return selectExercise(tx, id) as Exercise;
      }),
    remove: (id: string): void => setDeleted(id, deps.clock.now()),
    restore: (id: string): void => setDeleted(id, null),
    /** Most recently used exercise ids, newest first. */
    recentIds: (limit = 12): string[] =>
      db
        .select({ id: workoutExercise.exerciseId, last: sql<number>`max(${workout.startedAt})` })
        .from(workoutExercise)
        .innerJoin(workout, eq(workout.id, workoutExercise.workoutId))
        .where(and(isNull(workoutExercise.deletedAt), isNull(workout.deletedAt)))
        .groupBy(workoutExercise.exerciseId)
        .orderBy(desc(sql`max(${workout.startedAt})`), asc(workoutExercise.exerciseId))
        .limit(limit)
        .all()
        .map((r) => r.id),
  };
}
