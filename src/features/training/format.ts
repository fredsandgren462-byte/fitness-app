import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatClock } from '@/domain/training/rest';
import { summarizeSets } from '@/domain/training/summary';
import type { EffortScale, LoadType, LoggedSet, SetType, SetValues } from '@/domain/training/types';
import { useFormat } from '@/i18n';

export interface SetText {
  /** "80 kg × 8", "body weight + 10 kg × 6", "1:30", "5 km in 25:00". */
  values: (loadType: LoadType, v: SetValues) => string;
  /** The weight alone: "80 kg", "body weight + 10 kg", "25 kg assistance", "body weight". */
  load: (loadType: LoadType, loadKg: number | null) => string;
  /** "80 kg × 8, 8, 7" for the inline "Last:" line, or null with nothing to show. */
  summary: (loadType: LoadType, sets: readonly LoggedSet[]) => string | null;
  /** "RIR 2" / "@8", or null. */
  effort: (set: Pick<LoggedSet, 'rir' | 'rpe'>, scale: EffortScale) => string | null;
  /** One-letter badge for non-working sets ("W", "D", "F"), or null. */
  typeBadge: (type: SetType) => string | null;
}

export function useSetText(): SetText {
  const { t } = useTranslation('training');
  const format = useFormat();
  return useMemo(() => {
    const kg = (v: number) => format.decimal(v, 2);
    const km = (m: number) => format.decimal(m / 1000, 2);
    const load = (loadType: LoadType, loadKg: number | null, reps: string) => {
      switch (loadType) {
        case 'bodyweight_plus':
          return loadKg
            ? t('set.valuesAdded', { load: kg(loadKg), reps })
            : t('set.valuesBodyweight', { reps });
        case 'assisted':
          return loadKg
            ? t('set.valuesAssisted', { load: kg(loadKg), reps })
            : t('set.valuesBodyweight', { reps });
        default:
          return t('set.valuesLoad', { load: kg(loadKg ?? 0), reps });
      }
    };
    const distance = (distanceM: number, durationS: number | null) =>
      durationS
        ? t('set.valuesDistance', { km: km(distanceM), time: formatClock(durationS) })
        : t('set.valuesDistanceOnly', { km: km(distanceM) });

    return {
      load: (loadType, loadKg) => {
        if (loadType === 'bodyweight_plus' || loadType === 'assisted') {
          if (!loadKg) return t('set.loadBodyweight');
          return t(loadType === 'assisted' ? 'set.loadAssisted' : 'set.loadAdded', {
            load: kg(loadKg),
          });
        }
        return t('set.loadKg', { load: kg(loadKg ?? 0) });
      },
      values: (loadType, v) => {
        switch (loadType) {
          case 'time':
            return t('set.valuesTime', { time: formatClock(v.durationS ?? 0) });
          case 'distance_time':
            return distance(v.distanceM ?? 0, v.durationS);
          default:
            return load(loadType, v.loadKg, String(v.reps ?? 0));
        }
      },
      summary: (loadType, sets) => {
        const s = summarizeSets(loadType, sets);
        switch (s.kind) {
          case 'none':
            return null;
          case 'time':
            return s.durationsS.map(formatClock).join(', ') || null;
          case 'distance':
            return s.items.map((i) => distance(i.distanceM, i.durationS)).join(', ') || null;
          case 'load':
            return s.groups.map((g) => load(loadType, g.loadKg, g.reps.join(', '))).join(' · ');
        }
      },
      effort: (set, scale) => {
        if (scale === 'rpe' && set.rpe !== null)
          return t('effort.rpeShort', { value: format.decimal(set.rpe, 1) });
        if (scale === 'rir' && set.rir !== null)
          return t('effort.rirShort', { value: format.decimal(set.rir, 1) });
        // Logged on the other scale: still show it.
        if (set.rir !== null) return t('effort.rirShort', { value: format.decimal(set.rir, 1) });
        if (set.rpe !== null) return t('effort.rpeShort', { value: format.decimal(set.rpe, 1) });
        return null;
      },
      typeBadge: (type) =>
        type === 'warmup'
          ? t('setType.warmupShort')
          : type === 'drop'
            ? t('setType.dropShort')
            : type === 'failure'
              ? t('setType.failureShort')
              : null,
    };
  }, [t, format]);
}
