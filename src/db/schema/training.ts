import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { idColumn, syncColumns } from './common';

/**
 * Seeded library exercises have a stable id `ex_<seed_key>` and get their name from i18n
 * (`exercises:<seed_key>`); custom exercises have seed_key = null and a user-typed name.
 */
export const exercise = sqliteTable(
  'exercise',
  {
    id: idColumn(),
    seedKey: text('seed_key'),
    name: text('name'),
    equipment: text('equipment').notNull(),
    movementPattern: text('movement_pattern').notNull(),
    loadType: text('load_type').notNull(),
    bodyRegion: text('body_region').notNull(),
    /** null = settings default for the movement pattern. */
    defaultRestS: integer('default_rest_s'),
    /** null = default step for the equipment. */
    incrementKg: real('increment_kg'),
    isCustom: integer('is_custom', { mode: 'boolean' }).notNull(),
    ...syncColumns(),
  },
  (t) => [uniqueIndex('exercise_seed_key_idx').on(t.seedKey)],
);

export const exerciseMuscle = sqliteTable(
  'exercise_muscle',
  {
    id: idColumn(),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercise.id),
    muscle: text('muscle').notNull(),
    role: text('role').notNull(),
    ...syncColumns(),
  },
  (t) => [index('exercise_muscle_exercise_idx').on(t.exerciseId)],
);

export const routine = sqliteTable('routine', {
  id: idColumn(),
  name: text('name').notNull(),
  notes: text('notes'),
  position: integer('position').notNull(),
  ...syncColumns(),
});

export const routineExercise = sqliteTable(
  'routine_exercise',
  {
    id: idColumn(),
    routineId: text('routine_id')
      .notNull()
      .references(() => routine.id),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercise.id),
    position: integer('position').notNull(),
    supersetGroup: text('superset_group'),
    targetSets: integer('target_sets').notNull(),
    repMin: integer('rep_min'),
    repMax: integer('rep_max'),
    /** null = exercise / settings default. */
    restS: integer('rest_s'),
    notes: text('notes'),
    ...syncColumns(),
  },
  (t) => [index('routine_exercise_routine_idx').on(t.routineId)],
);

export const workout = sqliteTable(
  'workout',
  {
    id: idColumn(),
    /** null = freestyle. */
    routineId: text('routine_id').references(() => routine.id),
    /** Routine name at the time, so history reads right after a rename or delete. */
    title: text('title'),
    startedAt: integer('started_at').notNull(),
    /** null = in progress. */
    endedAt: integer('ended_at'),
    tzOffsetMin: integer('tz_offset_min').notNull(),
    dayKey: text('day_key').notNull(),
    /** Snapshot for body-weight and assisted lifts. */
    bodyweightKg: real('bodyweight_kg'),
    notes: text('notes'),
    /** Running rest timer (timestamp-based so it survives the app closing). */
    restStartedAt: integer('rest_started_at'),
    restDurationS: integer('rest_duration_s'),
    ...syncColumns(),
  },
  (t) => [index('workout_day_idx').on(t.dayKey), index('workout_started_idx').on(t.startedAt)],
);

export const workoutExercise = sqliteTable(
  'workout_exercise',
  {
    id: idColumn(),
    workoutId: text('workout_id')
      .notNull()
      .references(() => workout.id),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercise.id),
    position: integer('position').notNull(),
    supersetGroup: text('superset_group'),
    /** Planned working sets (from the routine); null = open-ended. */
    targetSets: integer('target_sets'),
    repMin: integer('rep_min'),
    repMax: integer('rep_max'),
    restS: integer('rest_s'),
    notes: text('notes'),
    ...syncColumns(),
  },
  (t) => [
    index('workout_exercise_workout_idx').on(t.workoutId),
    index('workout_exercise_exercise_idx').on(t.exerciseId),
  ],
);

/** A logged set. Planned-but-not-done sets are not stored; they are computed for display. */
export const setEntry = sqliteTable(
  'set_entry',
  {
    id: idColumn(),
    workoutExerciseId: text('workout_exercise_id')
      .notNull()
      .references(() => workoutExercise.id),
    position: integer('position').notNull(),
    setType: text('set_type').notNull(),
    /** External, added or assistance kg depending on the exercise's load type. */
    loadKg: real('load_kg'),
    reps: integer('reps'),
    rir: real('rir'),
    rpe: real('rpe'),
    durationS: integer('duration_s'),
    distanceM: real('distance_m'),
    completedAt: integer('completed_at').notNull(),
    notes: text('notes'),
    ...syncColumns(),
  },
  (t) => [index('set_entry_workout_exercise_idx').on(t.workoutExerciseId)],
);
