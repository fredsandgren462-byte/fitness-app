import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import {
  useRepoQuery,
  type AppSettings,
  type ProfileRecord,
  type Target,
  type WeightEntry,
} from '@/db/react';
import type { DayKey } from '@/domain/time/dayKey';

export function useSettings(): AppSettings {
  return useRepoQuery((r) => r.settings.get(), ['settings']);
}

export function useProfile(): ProfileRecord | null {
  return useRepoQuery((r) => r.profile.get(), ['profile']);
}

/** Today's logical day; refreshed when the app returns to the foreground (e.g. after midnight). */
export function useToday(): DayKey {
  const settings = useSettings();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setTick((t) => t + 1));
    return () => sub.remove();
  }, []);
  return useRepoQuery(
    (r) => r.settings.today(),
    ['settings'],
    `${tick}:${settings.dayBoundaryMin}`,
  );
}

export function useCurrentTarget(): Target | null {
  const today = useToday();
  return useRepoQuery((r) => r.targets.currentFor(today), ['target'], today);
}

export function useLatestWeight(): WeightEntry | null {
  return useRepoQuery((r) => r.weights.latest(), ['weight_entry']);
}
