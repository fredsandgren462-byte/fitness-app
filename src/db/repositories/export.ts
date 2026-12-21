import { isNull } from 'drizzle-orm';
import { z } from 'zod';
import * as schema from '../schema';
import type { AppDatabase } from '../types';

export const EXPORT_FORMAT = 'fitness-app-export';
export const EXPORT_VERSION = 1;

/** Tables in export order (parents before children, so a future import can insert in order). */
const EXPORT_TABLES = {
  profile: schema.profile,
  settings: schema.settings,
  target: schema.target,
  weight_entry: schema.weightEntry,
  exercise: schema.exercise,
  exercise_muscle: schema.exerciseMuscle,
  routine: schema.routine,
  routine_exercise: schema.routineExercise,
  workout: schema.workout,
  workout_exercise: schema.workoutExercise,
  set_entry: schema.setEntry,
} as const;
export type ExportTable = keyof typeof EXPORT_TABLES;

/** Columns stored as JSON text, written out as real JSON so the file is readable. */
const JSON_COLUMNS: Partial<Record<ExportTable, string[]>> = {
  profile: ['dietTags'],
  settings: ['platesKg'],
  target: ['explanation'],
};

export const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(EXPORT_VERSION),
  exportedAt: z.iso.datetime(),
  appVersion: z.string(),
  units: z.object({
    time: z.literal('UTC epoch milliseconds'),
    mass: z.literal('kg'),
    distance: z.literal('m'),
    duration: z.literal('s'),
    energy: z.literal('kcal'),
  }),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});
export type ExportFile = z.infer<typeof exportFileSchema>;

/** Everything you have saved (deleted items left out), as one versioned JSON document. */
export function buildExport(
  db: AppDatabase,
  opts: { nowMs: number; appVersion: string },
): ExportFile {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const [name, table] of Object.entries(EXPORT_TABLES) as [
    ExportTable,
    (typeof EXPORT_TABLES)[ExportTable],
  ][]) {
    const rows = db.select().from(table).where(isNull(table.deletedAt)).all() as Record<
      string,
      unknown
    >[];
    const jsonCols = JSON_COLUMNS[name] ?? [];
    tables[name] = rows.map((row) => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        if (k === 'deletedAt') continue;
        out[k] = jsonCols.includes(k) && typeof v === 'string' ? (JSON.parse(v) as unknown) : v;
      }
      return out;
    });
  }
  return exportFileSchema.parse({
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date(opts.nowMs).toISOString(),
    appVersion: opts.appVersion,
    units: {
      time: 'UTC epoch milliseconds',
      mass: 'kg',
      distance: 'm',
      duration: 's',
      energy: 'kcal',
    },
    tables,
  });
}
