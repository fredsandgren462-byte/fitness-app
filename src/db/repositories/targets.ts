import { and, desc, eq, isNull, lte } from 'drizzle-orm';
import { z } from 'zod';
import { ACTIVITY_LEVELS, GOALS, SEXES } from '@/domain/profile/types';
import type { DayKey } from '@/domain/time/dayKey';
import type { GuardrailNote, TargetReason, TargetResult } from '@/domain/energy/targets';
import { target } from '../schema';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';

export const TARGET_SOURCES = ['formula', 'adaptive', 'check_in', 'manual'] as const;
export type TargetSource = (typeof TARGET_SOURCES)[number];

export interface TargetExplanation {
  reasons: TargetReason[];
  notes: GuardrailNote[];
}

export interface Target {
  id: string;
  effectiveDayKey: DayKey;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fibreG: number | null;
  source: TargetSource;
  bmrKcal: number;
  tdeeKcal: number;
  explanation: TargetExplanation;
  belowBmrOverride: boolean;
  createdAt: number;
}

const num = z.number();
const reasonSchema = z.discriminatedUnion('code', [
  z.object({
    code: z.literal('bmr_mifflin'),
    bmrKcal: num,
    sex: z.enum(SEXES),
    weightKg: num,
    heightCm: num,
    ageYears: num,
  }),
  z.object({
    code: z.literal('tdee_activity'),
    activity: z.enum(ACTIVITY_LEVELS),
    factor: num,
    tdeeKcal: num,
  }),
  z.object({
    code: z.literal('goal_rate'),
    goal: z.enum(GOALS),
    ratePctPerWeek: num,
    kgPerWeek: num,
    deltaKcal: num,
  }),
  z.object({ code: z.literal('protein_per_kg'), gPerKg: num, weightKg: num, proteinG: num }),
  z.object({ code: z.literal('fat_pct'), pct: num, fatG: num }),
  z.object({ code: z.literal('carbs_remainder'), carbsG: num }),
]);
const noteSchema = z.discriminatedUnion('code', [
  z.object({
    code: z.literal('deficit_capped'),
    requestedKcal: num,
    cappedKcal: num,
    maxDeficitPct: num,
  }),
  z.object({ code: z.literal('bmr_floor'), requestedKcal: num, bmrKcal: num }),
  z.object({ code: z.literal('below_bmr_override'), kcal: num, bmrKcal: num }),
  z.object({ code: z.literal('fat_reduced_to_floor'), fromPct: num, toPct: num }),
  z.object({ code: z.literal('carbs_floored'), overshootKcal: num }),
]);
export const explanationSchema = z.object({
  reasons: z.array(reasonSchema),
  notes: z.array(noteSchema),
});

type Row = typeof target.$inferSelect;

function toTarget(row: Row): Target {
  return {
    id: row.id,
    effectiveDayKey: row.effectiveDayKey as DayKey,
    kcal: row.kcal,
    proteinG: row.proteinG,
    fatG: row.fatG,
    carbsG: row.carbsG,
    fibreG: row.fibreG,
    source: z.enum(TARGET_SOURCES).parse(row.source),
    bmrKcal: row.bmrKcal,
    tdeeKcal: row.tdeeKcal,
    explanation: explanationSchema.parse(JSON.parse(row.explanation)),
    belowBmrOverride: row.belowBmrOverride,
    createdAt: row.createdAt,
  };
}

export function insertTargetFromResult(
  db: AppDatabase,
  deps: Pick<RepoDeps, 'clock' | 'newId'>,
  args: {
    result: TargetResult;
    source: TargetSource;
    effectiveDayKey: DayKey;
    belowBmrOverride: boolean;
  },
): Target {
  const { result, source, effectiveDayKey, belowBmrOverride } = args;
  const now = deps.clock.now();
  const explanation: TargetExplanation = { reasons: result.reasons, notes: result.notes };
  const row = {
    id: deps.newId(),
    effectiveDayKey,
    kcal: result.kcal,
    proteinG: result.proteinG,
    fatG: result.fatG,
    carbsG: result.carbsG,
    fibreG: null,
    source,
    bmrKcal: result.bmrKcal,
    tdeeKcal: result.tdeeKcal,
    explanation: JSON.stringify(explanationSchema.parse(explanation)),
    belowBmrOverride,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  db.insert(target).values(row).run();
  return toTarget(row);
}

/** The target in force on a day: latest effective date ≤ day, newest first. */
export function selectTargetFor(db: AppDatabase, day: DayKey): Target | null {
  const row = db
    .select()
    .from(target)
    .where(and(isNull(target.deletedAt), lte(target.effectiveDayKey, day)))
    .orderBy(desc(target.effectiveDayKey), desc(target.createdAt))
    .limit(1)
    .get();
  return row ? toTarget(row) : null;
}

export function createTargetRepo(deps: RepoDeps) {
  const setDeleted = (id: string, deletedAt: number | null) =>
    writeTx(deps, ['target'], (tx) =>
      tx
        .update(target)
        .set({ deletedAt, updatedAt: deps.clock.now() })
        .where(eq(target.id, id))
        .run(),
    );
  return {
    currentFor: (day: DayKey): Target | null => selectTargetFor(deps.db, day),
    history: (): Target[] =>
      deps.db
        .select()
        .from(target)
        .where(isNull(target.deletedAt))
        .orderBy(desc(target.effectiveDayKey), desc(target.createdAt))
        .all()
        .map(toTarget),
    remove: (id: string): void => void setDeleted(id, deps.clock.now()),
    restore: (id: string): void => void setDeleted(id, null),
  };
}
