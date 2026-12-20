import enCommon from './locales/en/common.json';
import enOnboarding from './locales/en/onboarding.json';
import enSettings from './locales/en/settings.json';
import enTargets from './locales/en/targets.json';
import enToday from './locales/en/today.json';
import svCommon from './locales/sv/common.json';
import svOnboarding from './locales/sv/onboarding.json';
import svSettings from './locales/sv/settings.json';
import svTargets from './locales/sv/targets.json';
import svToday from './locales/sv/today.json';

export const NAMESPACES = ['common', 'onboarding', 'targets', 'today', 'settings'] as const;
export type Namespace = (typeof NAMESPACES)[number];

/** English is the source language; every other language must have the same keys (see i18n.test.ts). */
export const resources = {
  en: {
    common: enCommon,
    onboarding: enOnboarding,
    targets: enTargets,
    today: enToday,
    settings: enSettings,
  },
  sv: {
    common: svCommon,
    onboarding: svOnboarding,
    targets: svTargets,
    today: svToday,
    settings: svSettings,
  },
} as const;

export type Language = keyof typeof resources;
export const SUPPORTED_LANGUAGES = Object.keys(resources) as Language[];

/** Each language's name in that language (shown in the language picker). */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', sv: 'Svenska' };
