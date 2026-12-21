import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/*
 * Derived tables: caches computed at save time from the logged sets (see src/db/derived).
 * They are NOT user records: no soft delete, never exported, and rebuilt from scratch whenever
 * their inputs change in bulk (day boundary, week start, a new derivation version).
 */

/** One row per exercise per workout: the numbers charts, records and stall checks read. */
export const exerciseSessionStat = sqliteTable(
  'exercise_session_stat',
  {
    workoutId: text('workout_id').notNull(),
    exerciseId: text('exercise_id').notNull(),
    dayKey: text('day_key').notNull(),
    startedAt: integer('started_at').notNull(),
    bestE1rmKg: real('best_e1rm_kg'),
    bestE1rmBrzyckiKg: real('best_e1rm_brzycki_kg'),
    topLoadKg: real('top_load_kg'),
    topReps: integer('top_reps'),
    volumeKg: real('volume_kg'),
    hardSets: integer('hard_sets').notNull(),
    workingSets: integer('working_sets').notNull(),
    bestDurationS: integer('best_duration_s'),
    totalDistanceM: real('total_distance_m'),
  },
  (t) => [
    primaryKey({ columns: [t.workoutId, t.exerciseId] }),
    index('exercise_session_stat_exercise_idx').on(t.exerciseId, t.startedAt),
  ],
);

/** A record broken in a workout (at most one per kind per exercise per workout). */
export const personalRecord = sqliteTable(
  'personal_record',
  {
    /** `${workoutId}:${exerciseId}:${kind}`, so a rebuild produces the same rows. */
    id: text('id').primaryKey(),
    exerciseId: text('exercise_id').notNull(),
    workoutId: text('workout_id').notNull(),
    /** null for session volume. */
    setEntryId: text('set_entry_id'),
    kind: text('kind').notNull(),
    value: real('value').notNull(),
    previousValue: real('previous_value').notNull(),
    loadKg: real('load_kg'),
    reps: integer('reps'),
    achievedAt: integer('achieved_at').notNull(),
  },
  (t) => [
    index('personal_record_exercise_idx').on(t.exerciseId, t.achievedAt),
    index('personal_record_workout_idx').on(t.workoutId),
  ],
);

/** Hard sets per muscle per week (secondary muscles count ½). */
export const muscleWeekVolume = sqliteTable(
  'muscle_week_volume',
  {
    /** Day key of the first day of the week (settings.week_starts_on). */
    weekKey: text('week_key').notNull(),
    muscle: text('muscle').notNull(),
    hardSets: real('hard_sets').notNull(),
  },
  (t) => [primaryKey({ columns: [t.weekKey, t.muscle] })],
);

/** Which version of the derivation rules the caches were built with. */
export const derivedState = sqliteTable('derived_state', {
  name: text('name').primaryKey(),
  version: integer('version').notNull(),
});
