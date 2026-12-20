import type { OffsetResolver } from '@/domain/time/localTime';

/**
 * Real-world offsets from Node's bundled ICU time-zone data, for tests only.
 * On the phone the device supplies offsets; domain code never depends on Intl time zones.
 */
export function intlOffsetResolver(timeZone: string): OffsetResolver {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return (utcMs: number) => {
    const parts: Record<string, number> = {};
    for (const p of fmt.formatToParts(new Date(utcMs))) {
      if (p.type !== 'literal') parts[p.type] = Number(p.value);
    }
    const asUtc = Date.UTC(
      parts.year ?? 0,
      (parts.month ?? 1) - 1,
      parts.day ?? 1,
      parts.hour ?? 0,
      parts.minute ?? 0,
      parts.second ?? 0,
    );
    const wholeSecond = Math.floor(utcMs / 1000) * 1000;
    return Math.round((asUtc - wholeSecond) / 60_000);
  };
}

export const stockholm = intlOffsetResolver('Europe/Stockholm');
export const newYork = intlOffsetResolver('America/New_York');
export const lordHowe = intlOffsetResolver('Australia/Lord_Howe');
