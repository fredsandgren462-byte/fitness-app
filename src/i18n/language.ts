import { SUPPORTED_LANGUAGES, type Language } from './resources';

function languageOf(tag: string): string {
  return tag.toLowerCase().split(/[-_]/)[0] ?? '';
}

export function isSupportedLanguage(code: string): code is Language {
  return (SUPPORTED_LANGUAGES as string[]).includes(code);
}

/**
 * The app language: the user's explicit choice if supported, otherwise the first supported
 * language in the device's preference list, otherwise English.
 */
export function pickLanguage(preferred: string | null, deviceTags: readonly string[]): Language {
  if (preferred && isSupportedLanguage(languageOf(preferred)))
    return languageOf(preferred) as Language;
  for (const tag of deviceTags) {
    const code = languageOf(tag);
    if (isSupportedLanguage(code)) return code;
  }
  return 'en';
}

/**
 * BCP 47 tag for Intl formatting: the device's full tag when its language matches
 * (keeps regional formats such as sv-FI), otherwise the bare language code.
 */
export function formattingLocale(language: Language, deviceTags: readonly string[]): string {
  return deviceTags.find((t) => languageOf(t) === language) ?? language;
}
