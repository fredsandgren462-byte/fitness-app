import { getCalendars, getLocales } from 'expo-localization';

/** IANA time zone of the device, e.g. Europe/Stockholm. */
export function deviceTimeZone(): string {
  return getCalendars()[0]?.timeZone ?? 'UTC';
}

/** Device language preference order, e.g. ['sv-SE', 'en-US']. */
export function deviceLanguageTags(): string[] {
  return getLocales().map((l) => l.languageTag);
}
