import { useMemo } from 'react';
import {
  useRepoQuery,
  type ExerciseProgress,
  type ItemAdvice,
  type PersonalRecord,
} from '@/db/react';
import type { MuscleSets } from '@/domain/training/volume';
import type { DayKey } from '@/domain/time/dayKey';

const SET_TABLES = [
  'workout',
  'workout_exercise',
  'set_entry',
  'exercise',
  'exercise_muscle',
] as const;
const PROGRESS_TABLES = [
  ...SET_TABLES,
  'exercise_session_stat',
  'personal_record',
  'settings',
] as const;

export function useExerciseProgress(exerciseId: string): ExerciseProgress | null {
  return useRepoQuery(
    (r) => (r.exercises.get(exerciseId) ? r.progress.exercise(exerciseId) : null),
    PROGRESS_TABLES,
    exerciseId,
  );
}

/** Next-step suggestion and stall flag for an exercise in a workout. */
export function useItemAdvice(itemId: string | null): ItemAdvice | null {
  return useRepoQuery(
    (r) => (itemId ? r.progress.advice(itemId) : null),
    PROGRESS_TABLES,
    itemId ?? '',
  );
}

export function useWorkoutRecords(workoutId: string): PersonalRecord[] {
  return useRepoQuery((r) => r.progress.workoutRecords(workoutId), ['personal_record'], workoutId);
}

export function useWeekVolume(weekKey: DayKey): MuscleSets {
  return useRepoQuery((r) => r.progress.week(weekKey), ['muscle_week_volume'], weekKey);
}

export function useWeekRange(): { current: DayKey; first: DayKey | null } {
  return useRepoQuery((r) => r.progress.weekRange(), ['muscle_week_volume', 'settings']);
}

/** Ids of the sets in a workout that hold one of its records (for the badges). */
export function useRecordSetIds(workoutId: string): ReadonlySet<string> {
  const records = useWorkoutRecords(workoutId);
  return useMemo(
    () => new Set(records.flatMap((r) => (r.setEntryId ? [r.setEntryId] : []))),
    [records],
  );
}
