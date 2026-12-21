import type { DecimalSeparator } from '@/domain/units/parseNumber';
import type { DayKey } from '@/domain/time/dayKey';

export interface Formatters {
  locale: string;
  decimalSeparator: DecimalSeparator;
  /** Fixed number of decimals, grouped per locale ("2 760", "82,5"). */
  number(value: number, decimals?: number): string;
  /** Up to `maxDecimals`, no trailing zeros ("80", "80,5"). */
  decimal(value: number, maxDecimals?: number): string;
  /** A calendar day, e.g. "Sunday 20 December" / "söndag 20 december". */
  day(key: DayKey, style?: 'long' | 'short'): string;
  /** A wall-clock time in the locale's style ("18:05" / "6:05 PM"). */
  time(hour: number, minute: number): string;
}

/**
 * Locale-aware formatting using only Intl features Hermes supports on iOS
 * (NumberFormat.format and DateTimeFormat.format; no formatToParts, no timeZone option).
 */
export function createFormatters(locale: string): Formatters {
  const cache = new Map<string, Intl.NumberFormat>();
  const nf = (min: number, max: number) => {
    const key = `${min}-${max}`;
    let f = cache.get(key);
    if (!f) {
      f = new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: max });
      cache.set(key, f);
    }
    return f;
  };
  const sample = nf(1, 1).format(1.5);
  const decimalSeparator: DecimalSeparator = sample.includes(',') ? ',' : '.';
  const longDay = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const shortDay = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
  const clock = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' });

  return {
    locale,
    decimalSeparator,
    number: (value, decimals = 0) => nf(decimals, decimals).format(value),
    decimal: (value, maxDecimals = 1) => nf(0, maxDecimals).format(value),
    day: (key, style = 'long') => {
      const [y, m, d] = key.split('-').map(Number) as [number, number, number];
      // Local noon on that calendar date: formatting in the device zone can never shift the date.
      const date = new Date(y, m - 1, d, 12);
      return (style === 'long' ? longDay : shortDay).format(date);
    },
    // A date with no DST change in any zone, so the wall time is shown exactly as given.
    time: (hour, minute) => clock.format(new Date(2000, 0, 1, hour, minute)),
  };
}
