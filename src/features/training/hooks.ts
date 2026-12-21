import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useClock,
  useRepoQuery,
  type Exercise,
  type PreviousSession,
  type Routine,
  type RoutineItem,
  type Workout,
  type WorkoutDetail,
  type WorkoutSummary,
} from '@/db/react';

const WORKOUT_TABLES = ['workout', 'workout_exercise', 'set_entry'] as const;
const EXERCISE_TABLES = ['exercise', 'exercise_muscle'] as const;

export function useActiveWorkout(): Workout | null {
  return useRepoQuery((r) => r.workouts.active(), ['workout']);
}

export function useWorkoutDetail(id: string | null): WorkoutDetail | null {
  return useRepoQuery((r) => (id ? r.workouts.detail(id) : null), WORKOUT_TABLES, id ?? '');
}

/** Sets logged in the active workout (for the "in progress" cards). */
export function useActiveSetCount(): number {
  return useRepoQuery((r) => {
    const active = r.workouts.active();
    const detail = active ? r.workouts.detail(active.id) : null;
    return detail?.exercises.reduce((n, e) => n + e.sets.length, 0) ?? 0;
  }, WORKOUT_TABLES);
}

export function useHistory(): WorkoutSummary[] {
  return useRepoQuery((r) => r.workouts.history(), WORKOUT_TABLES);
}

export function usePreviousSession(
  exerciseId: string,
  workout: Pick<Workout, 'id' | 'startedAt'>,
): PreviousSession | null {
  return useRepoQuery(
    (r) =>
      r.workouts.previousSession(exerciseId, {
        workoutId: workout.id,
        startedAt: workout.startedAt,
      }),
    WORKOUT_TABLES,
    `${exerciseId}:${workout.id}:${workout.startedAt}`,
  );
}

/** Every exercise that is not deleted (library + your own). */
export function useExercises(): Exercise[] {
  return useRepoQuery((r) => r.exercises.list(), EXERCISE_TABLES);
}

export function useExercise(id: string | null): Exercise | null {
  return useRepoQuery((r) => (id ? r.exercises.get(id) : null), EXERCISE_TABLES, id ?? '');
}

/** Exercises by id, deleted ones included (old workouts can still name them). */
export function useExerciseMap(ids: readonly string[]): Map<string, Exercise> {
  const key = ids.join(',');
  return useRepoQuery((r) => r.exercises.getMany(key ? key.split(',') : []), EXERCISE_TABLES, key);
}

export function useRecentExerciseIds(): string[] {
  return useRepoQuery((r) => r.exercises.recentIds(), WORKOUT_TABLES);
}

export function useRoutines(): Routine[] {
  return useRepoQuery((r) => r.routines.list(), ['routine', 'routine_exercise']);
}

export function useRoutine(id: string): Routine | null {
  return useRepoQuery((r) => r.routines.get(id), ['routine', 'routine_exercise'], id);
}

export function useRoutineItems(id: string): RoutineItem[] {
  return useRepoQuery((r) => r.routines.items(id), ['routine_exercise'], id);
}

/** Library exercises are named in the current language; your own keep the name you gave them. */
export function useExerciseName(): (ex: Exercise | null | undefined) => string {
  const { t } = useTranslation(['exercises', 'training']);
  return useCallback(
    (ex) => {
      if (!ex) return t('training:exercise.deletedCustom');
      if (ex.seedKey) return t(ex.seedKey as never, { ns: 'exercises', defaultValue: ex.seedKey });
      return ex.name ?? '';
    },
    [t],
  );
}

/**
 * The app clock's time, refreshed every `intervalMs`. Mount the component that uses it only while
 * it is needed (e.g. while resting): the first value is read at mount.
 */
export function useNow(intervalMs: number): number {
  const clock = useClock();
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    const id = setInterval(() => setNow(clock.now()), intervalMs);
    return () => clearInterval(id);
  }, [clock, intervalMs]);
  return now;
}
