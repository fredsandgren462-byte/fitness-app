import { and, desc, eq, isNull, lte } from 'drizzle-orm';
import { z } from 'zod';
import { dayKeyFor, type DayKey } from '@/domain/time/dayKey';
import { PROFILE_LIMITS } from '@/domain/profile/types';
import { weightEntry } from '../schema';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';
import { ensureSettings } from './settings';

export interface WeightEntry {
  id: string;
  measuredAt: number;
  tzOffsetMin: number;
  dayKey: DayKey;
  weightKg: number;
  note: string | null;
}

export const weightInputSchema = z.object({
  weightKg: z.number().min(PROFILE_LIMITS.weightKg.min).max(PROFILE_LIMITS.weightKg.max),
  measuredAt: z.number().int().optional(),
  note: z.string().max(500).nullable().optional(),
});
export type WeightInput = z.input<typeof weightInputSchema>;

type Row = typeof weightEntry.$inferSelect;
const toEntry = (r: Row): WeightEntry => ({
  id: r.id,
  measuredAt: r.measuredAt,
  tzOffsetMin: r.tzOffsetMin,
  dayKey: r.dayKey as DayKey,
  weightKg: r.weightKg,
  note: r.note,
});

export function insertWeight(
  db: AppDatabase,
  deps: Pick<RepoDeps, 'clock' | 'newId'>,
  input: WeightInput,
): WeightEntry {
  const valid = weightInputSchema.parse(input);
  const now = deps.clock.now();
  const measuredAt = valid.measuredAt ?? now;
  const tzOffsetMin = deps.clock.offsetAt(measuredAt);
  const { dayBoundaryMin } = ensureSettings(db, deps);
  const entry: WeightEntry = {
    id: deps.newId(),
    measuredAt,
    tzOffsetMin,
    dayKey: dayKeyFor(measuredAt, tzOffsetMin, dayBoundaryMin),
    weightKg: valid.weightKg,
    note: valid.note ?? null,
  };
  db.insert(weightEntry)
    .values({ ...entry, createdAt: now, updatedAt: now, deletedAt: null })
    .run();
  return entry;
}

export function selectLatestWeight(db: AppDatabase, onOrBefore?: DayKey): WeightEntry | null {
  const where = onOrBefore
    ? and(isNull(weightEntry.deletedAt), lte(weightEntry.dayKey, onOrBefore))
    : isNull(weightEntry.deletedAt);
  const row = db
    .select()
    .from(weightEntry)
    .where(where)
    .orderBy(desc(weightEntry.measuredAt))
    .limit(1)
    .get();
  return row ? toEntry(row) : null;
}

export function createWeightRepo(deps: RepoDeps) {
  const setDeleted = (id: string, deletedAt: number | null) =>
    writeTx(deps, ['weight_entry'], (tx) =>
      tx
        .update(weightEntry)
        .set({ deletedAt, updatedAt: deps.clock.now() })
        .where(eq(weightEntry.id, id))
        .run(),
    );
  return {
    add: (input: WeightInput): WeightEntry =>
      writeTx(deps, ['weight_entry'], (tx) => insertWeight(tx, deps, input)),
    latest: (onOrBefore?: DayKey): WeightEntry | null => selectLatestWeight(deps.db, onOrBefore),
    remove: (id: string): void => void setDeleted(id, deps.clock.now()),
    restore: (id: string): void => void setDeleted(id, null),
  };
}
