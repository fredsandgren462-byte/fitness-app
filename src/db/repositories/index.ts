import type { RepoDeps } from '../types';
import {
  changeDayBoundary,
  completeOnboarding,
  recalculateTargets,
  type OnboardingInput,
} from './actions';
import { createProfileRepo } from './profile';
import { createSettingsRepo } from './settings';
import { createTargetRepo } from './targets';
import { createWeightRepo } from './weights';

export function createRepos(deps: RepoDeps) {
  return {
    settings: createSettingsRepo(deps),
    profile: createProfileRepo(deps),
    targets: createTargetRepo(deps),
    weights: createWeightRepo(deps),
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
