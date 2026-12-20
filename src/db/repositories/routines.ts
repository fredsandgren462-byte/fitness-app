import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  ROUTINE_EXERCISE_DEFAULTS,
  ROUTINE_LIMITS,
  REST_LIMITS_S,
} from '@/domain/training/constants';
import { moveIndex, toggleSupersetWithPrevious } from '@/domain/training/supersets';
import { fieldsFor } from '@/domain/training/types';
import { routine, routineExercise } from '../schema';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';
import { selectExercise } from './exercises';

export interface Routine {
  id: string;
  name: string;
  notes: string | null;
  position: number;
  exerciseCount: number;
}

export interface RoutineItem {
  id: string;
  routineId: string;
  exerciseId: string;
  position: number;
  supersetGroup: string | null;
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
  /** null = exercise / settings default. */
  restS: number | null;
  notes: string | null;
}

const nameSchema = z.string().trim().min(1).max(60);
const notesSchema = z.string().trim().max(1000).nullable();
const reps = z.number().int().min(ROUTINE_LIMITS.reps.min).max(ROUTINE_LIMITS.reps.max).nullable();
export const routineItemPatchSchema = z
  .object({
    targetSets: z
      .number()
      .int()
      .min(ROUTINE_LIMITS.targetSets.min)
      .max(ROUTINE_LIMITS.targetSets.max),
    repMin: reps,
    repMax: reps,
    restS: z.number().int().min(REST_LIMITS_S.min).max(REST_LIMITS_S.max).nullable(),
    notes: notesSchema,
  })
  .partial();
export type RoutineItemPatch = z.input<typeof routineItemPatchSchema>;

export class NotFoundError extends Error {
  constructor(what: string, id: string) {
    super(`${what} not found: ${id}`);
    this.name = 'NotFoundError';
  }
}

const toItem = (r: typeof routineExercise.$inferSelect): RoutineItem => ({
  id: r.id,
  routineId: r.routineId,
  exerciseId: r.exerciseId,
  position: r.position,
  supersetGroup: r.supersetGroup,
  targetSets: r.targetSets,
  repMin: r.repMin,
  repMax: r.repMax,
  restS: r.restS,
  notes: r.notes,
});

export function selectRoutineItems(db: AppDatabase, routineId: string): RoutineItem[] {
  return db
    .select()
    .from(routineExercise)
    .where(and(eq(routineExercise.routineId, routineId), isNull(routineExercise.deletedAt)))
    .orderBy(asc(routineExercise.position), asc(routineExercise.createdAt))
    .all()
    .map(toItem);
}

export function selectRoutine(db: AppDatabase, id: string): Routine | null {
  const r = db
    .select()
    .from(routine)
    .where(and(eq(routine.id, id), isNull(routine.deletedAt)))
    .get();
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    notes: r.notes,
    position: r.position,
    exerciseCount: selectRoutineItems(db, id).length,
  };
}

/** Rewrites positions 0..n-1 and superset groups for a list in its new order. */
function writeOrder(
  tx: AppDatabase,
  items: RoutineItem[],
  groups: (string | null)[],
  now: number,
): void {
  items.forEach((item, i) => {
    const group = groups[i] ?? null;
    if (item.position !== i || item.supersetGroup !== group) {
      tx.update(routineExercise)
        .set({ position: i, supersetGroup: group, updatedAt: now })
        .where(eq(routineExercise.id, item.id))
        .run();
    }
  });
}

export function createRoutineRepo(deps: RepoDeps) {
  const { db } = deps;
  const tables = ['routine', 'routine_exercise'] as const;
  const itemOrThrow = (tx: AppDatabase, itemId: string) => {
    const r = tx.select().from(routineExercise).where(eq(routineExercise.id, itemId)).get();
    if (!r) throw new NotFoundError('routine item', itemId);
    return toItem(r);
  };
  const setRoutineDeleted = (id: string, deletedAt: number | null): void =>
    writeTx(deps, tables, (tx) => {
      tx.update(routine)
        .set({ deletedAt, updatedAt: deps.clock.now() })
        .where(eq(routine.id, id))
        .run();
    });
  const setItemDeleted = (id: string, deletedAt: number | null): void =>
    writeTx(deps, tables, (tx) => {
      tx.update(routineExercise)
        .set({ deletedAt, updatedAt: deps.clock.now() })
        .where(eq(routineExercise.id, id))
        .run();
    });

  return {
    list: (): Routine[] => {
      const counts = db
        .select({ routineId: routineExercise.routineId, n: sql<number>`count(*)` })
        .from(routineExercise)
        .where(isNull(routineExercise.deletedAt))
        .groupBy(routineExercise.routineId)
        .all();
      const byId = new Map(counts.map((c) => [c.routineId, c.n]));
      return db
        .select()
        .from(routine)
        .where(isNull(routine.deletedAt))
        .orderBy(asc(routine.position), asc(routine.createdAt))
        .all()
        .map((r) => ({
          id: r.id,
          name: r.name,
          notes: r.notes,
          position: r.position,
          exerciseCount: byId.get(r.id) ?? 0,
        }));
    },
    get: (id: string): Routine | null => selectRoutine(db, id),
    items: (id: string): RoutineItem[] => selectRoutineItems(db, id),
    create: (name: string): Routine =>
      writeTx(deps, tables, (tx) => {
        const now = deps.clock.now();
        const max = tx
          .select({ p: sql<number | null>`max(${routine.position})` })
          .from(routine)
          .where(isNull(routine.deletedAt))
          .get();
        const id = deps.newId();
        const position = (max?.p ?? -1) + 1;
        tx.insert(routine)
          .values({
            id,
            name: nameSchema.parse(name),
            notes: null,
            position,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          })
          .run();
        return { id, name: nameSchema.parse(name), notes: null, position, exerciseCount: 0 };
      }),
    update: (id: string, patch: { name?: string; notes?: string | null }): void =>
      writeTx(deps, tables, (tx) => {
        const values = {
          ...(patch.name !== undefined ? { name: nameSchema.parse(patch.name) } : {}),
          ...(patch.notes !== undefined ? { notes: notesSchema.parse(patch.notes) || null } : {}),
        };
        tx.update(routine)
          .set({ ...values, updatedAt: deps.clock.now() })
          .where(eq(routine.id, id))
          .run();
      }),
    remove: (id: string): void => setRoutineDeleted(id, deps.clock.now()),
    restore: (id: string): void => setRoutineDeleted(id, null),

    addExercise: (routineId: string, exerciseId: string): RoutineItem =>
      writeTx(deps, tables, (tx) => {
        const ex = selectExercise(tx, exerciseId);
        if (!ex) throw new NotFoundError('exercise', exerciseId);
        if (!selectRoutine(tx, routineId)) throw new NotFoundError('routine', routineId);
        const now = deps.clock.now();
        const usesReps = fieldsFor(ex.loadType).reps;
        const item: RoutineItem = {
          id: deps.newId(),
          routineId,
          exerciseId,
          position: selectRoutineItems(tx, routineId).length,
          supersetGroup: null,
          targetSets: ROUTINE_EXERCISE_DEFAULTS.targetSets,
          repMin: usesReps ? ROUTINE_EXERCISE_DEFAULTS.repMin : null,
          repMax: usesReps ? ROUTINE_EXERCISE_DEFAULTS.repMax : null,
          restS: null,
          notes: null,
        };
        tx.insert(routineExercise)
          .values({ ...item, createdAt: now, updatedAt: now, deletedAt: null })
          .run();
        return item;
      }),
    updateItem: (itemId: string, patch: RoutineItemPatch): RoutineItem =>
      writeTx(deps, tables, (tx) => {
        const current = itemOrThrow(tx, itemId);
        const v = routineItemPatchSchema.parse(patch);
        const next = { ...current, ...v };
        // Keep the range valid: moving one end past the other moves both.
        if (next.repMin !== null && next.repMax !== null && next.repMin > next.repMax) {
          if (v.repMin !== undefined) next.repMax = next.repMin;
          else next.repMin = next.repMax;
        }
        tx.update(routineExercise)
          .set({
            targetSets: next.targetSets,
            repMin: next.repMin,
            repMax: next.repMax,
            restS: next.restS,
            notes: next.notes || null,
            updatedAt: deps.clock.now(),
          })
          .where(eq(routineExercise.id, itemId))
          .run();
        return next;
      }),
    moveItem: (itemId: string, dir: -1 | 1): void =>
      writeTx(deps, tables, (tx) => {
        const item = itemOrThrow(tx, itemId);
        const items = selectRoutineItems(tx, item.routineId);
        const index = items.findIndex((i) => i.id === itemId);
        const order = moveIndex(items.length, index, dir).map((i) => items[i] as RoutineItem);
        writeOrder(
          tx,
          order,
          order.map((i) => i.supersetGroup),
          deps.clock.now(),
        );
      }),
    setSupersetWithPrevious: (itemId: string, on: boolean): void =>
      writeTx(deps, tables, (tx) => {
        const item = itemOrThrow(tx, itemId);
        const items = selectRoutineItems(tx, item.routineId);
        const index = items.findIndex((i) => i.id === itemId);
        writeOrder(
          tx,
          items,
          toggleSupersetWithPrevious(items, index, on, deps.newId()),
          deps.clock.now(),
        );
      }),
    removeItem: (itemId: string): void => setItemDeleted(itemId, deps.clock.now()),
    restoreItem: (itemId: string): void => setItemDeleted(itemId, null),
  };
}
