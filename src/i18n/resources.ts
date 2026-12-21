import enCommon from './locales/en/common.json';
import enExercises from './locales/en/exercises.json';
import enOnboarding from './locales/en/onboarding.json';
import enProgress from './locales/en/progress.json';
import enSettings from './locales/en/settings.json';
import enTargets from './locales/en/targets.json';
import enToday from './locales/en/today.json';
import enTraining from './locales/en/training.json';
import svCommon from './locales/sv/common.json';
import svExercises from './locales/sv/exercises.json';
import svOnboarding from './locales/sv/onboarding.json';
import svProgress from './locales/sv/progress.json';
import svSettings from './locales/sv/settings.json';
import svTargets from './locales/sv/targets.json';
import svToday from './locales/sv/today.json';
import svTraining from './locales/sv/training.json';

export const NAMESPACES = [
  'common',
  'onboarding',
  'targets',
  'today',
  'settings',
  'training',
  'exercises',
  'progress',
] as const;
export type Namespace = (typeof NAMESPACES)[number];

/** English is the source language; every other language must have the same keys (see i18n.test.ts). */
export const resources = {
  en: {
    common: enCommon,
    onboarding: enOnboarding,
    targets: enTargets,
    today: enToday,
    settings: enSettings,
    training: enTraining,
    exercises: enExercises,
    progress: enProgress,
  },
  sv: {
    common: svCommon,
    onboarding: svOnboarding,
    targets: svTargets,
    today: svToday,
    settings: svSettings,
    training: svTraining,
    exercises: svExercises,
    progress: svProgress,
  },
} as const;

export type Language = keyof typeof resources;
export const SUPPORTED_LANGUAGES = Object.keys(resources) as Language[];

/** Each language's name in that language (shown in the language picker). */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', sv: 'Svenska' };
