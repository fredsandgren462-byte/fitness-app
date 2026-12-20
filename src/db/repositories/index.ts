import type { RepoDeps } from '../types';
import {
  changeDayBoundary,
  completeOnboarding,
  recalculateTargets,
  type OnboardingInput,
} from './actions';
import { createExerciseRepo } from './exercises';
import { buildExport } from './export';
import { createProfileRepo } from './profile';
import { createProgressRepo } from './progress';
import { createRoutineRepo } from './routines';
import { createSettingsRepo } from './settings';
import { createTargetRepo } from './targets';
import { createWeightRepo } from './weights';
import { createWorkoutRepo } from './workouts';

export function createRepos(deps: RepoDeps) {
  return {
    settings: createSettingsRepo(deps),
    profile: createProfileRepo(deps),
    targets: createTargetRepo(deps),
    weights: createWeightRepo(deps),
    exercises: createExerciseRepo(deps),
    routines: createRoutineRepo(deps),
    workouts: createWorkoutRepo(deps),
    progress: createProgressRepo(deps),
    exportAll: (appVersion: string) =>
      buildExport(deps.db, { nowMs: deps.clock.now(), appVersion }),
    actions: {
      completeOnboarding: (input: OnboardingInput) => completeOnboarding(deps, input),
      recalculateTargets: () => recalculateTargets(deps),
      changeDayBoundary: (minutes: number) => changeDayBoundary(deps, minutes),
    },
  };
}

export type Repos = ReturnType<typeof createRepos>;

export type { AppSettings, SettingsPatch, ThemePreference } from './settings';
export { THEMES, DEFAULT_SETTINGS, settingsPatchSchema } from './settings';
export type { ProfileRecord } from './profile';
export { profileSchema } from './profile';
export type { Target, TargetExplanation, TargetSource } from './targets';
export type { WeightEntry, WeightInput } from './weights';
export { MissingDataError, InvalidAgeError, type OnboardingInput } from './actions';
export type { Exercise, CustomExerciseInput } from './exercises';
export { customExerciseSchema, NotCustomExerciseError } from './exercises';
export type { Routine, RoutineItem, RoutineItemPatch } from './routines';
export { NotFoundError } from './routines';
export type {
  Workout,
  WorkoutDetail,
  WorkoutExerciseItem,
  WorkoutSummary,
  SetEntry,
  SetInput,
  PreviousSession,
} from './workouts';
export { ActiveWorkoutExistsError, InvalidSetError } from './workouts';
export type {
  ExerciseBests,
  ExerciseProgress,
  ExerciseSessionStat,
  ItemAdvice,
  PersonalRecord,
  StallInfo,
} from './progress';
export { EXPORT_FORMAT, EXPORT_VERSION, exportFileSchema, type ExportFile } from './export';
