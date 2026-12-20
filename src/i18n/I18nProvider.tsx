import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createFormatters, type Formatters } from './format';
import { createI18n } from './instance';
import { formattingLocale, pickLanguage } from './language';
import type { Language } from './resources';

interface I18nContextValue {
  language: Language;
  format: Formatters;
}

const FormatContext = createContext<I18nContextValue | null>(null);

export interface I18nProviderProps {
  /** Explicit choice from settings, or null to follow the device. */
  preferred: string | null;
  deviceTags: readonly string[];
  children: ReactNode;
}

export function I18nProvider({ preferred, deviceTags, children }: I18nProviderProps) {
  const language = pickLanguage(preferred, deviceTags);
  const i18n = useMemo(() => createI18n(language), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (i18n.language !== language) void i18n.changeLanguage(language);
  }, [i18n, language]);

  const tagsKey = deviceTags.join(',');
  const value = useMemo<I18nContextValue>(
    () => ({ language, format: createFormatters(formattingLocale(language, tagsKey.split(','))) }),
    [language, tagsKey],
  );

  return (
    <I18nextProvider i18n={i18n}>
      <FormatContext.Provider value={value}>{children}</FormatContext.Provider>
    </I18nextProvider>
  );
}

export function useFormat(): Formatters {
  const ctx = useContext(FormatContext);
  if (!ctx) throw new Error('useFormat must be used inside <I18nProvider>');
  return ctx.format;
}

export function useLanguage(): Language {
  const ctx = useContext(FormatContext);
  if (!ctx) throw new Error('useLanguage must be used inside <I18nProvider>');
  return ctx.language;
}
