import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { StallInfo } from '@/db/react';
import type { Progression } from '@/domain/training/progression';
import type { PrKind } from '@/domain/training/prs';
import type { LoadType } from '@/domain/training/types';
import type { DayKey } from '@/domain/time/dayKey';
import { useFormat } from '@/i18n';
import { useSetText } from '../training/format';

export interface RecordLike {
  kind: PrKind;
  value: number;
  previous: number;
  loadKg: number | null;
}

export interface ProgressText {
  kg: (v: number) => string;
  /** Title ("Next: 82.5 kg × 8") and the rule with its numbers. */
  advice: (p: Progression, loadType: LoadType) => { title: string; why: string };
  stall: (s: StallInfo) => { title: string; why: string; action: string };
  /** "Heaviest weight: 82.5 kg (was 80 kg)". */
  record: (r: RecordLike, loadType: LoadType) => string;
}

export function useProgressText(): ProgressText {
  const { t } = useTranslation('progress');
  const format = useFormat();
  const text = useSetText();
  return useMemo(() => {
    const kg = (v: number) => format.decimal(v, 1);
    const day = (k: DayKey) => format.day(k, 'short');
    return {
      kg,
      advice: (p, loadType) => {
        const range = { min: p.repMin, max: p.repMax, reps: p.reps.join(', ') };
        const note = p.defaultRange ? ` ${t('advice.defaultRange')}` : '';
        if (p.kind === 'increase') {
          return {
            title: t('advice.next', {
              set: text.values(loadType, {
                loadKg: p.toKg,
                reps: p.repMin,
                durationS: null,
                distanceM: null,
              }),
            }),
            why:
              t('advice.increaseWhy', {
                ...range,
                from: text.load(loadType, p.fromKg),
                change: t(loadType === 'assisted' ? 'advice.changeAssist' : 'advice.changeAdd', {
                  step: format.decimal(p.stepKg, 2),
                }),
              }) + note,
          };
        }
        const title = t('advice.holdNext', { load: text.load(loadType, p.loadKg) });
        const why =
          p.reason === 'below_min'
            ? t('advice.belowMinWhy', range)
            : p.reason === 'in_range'
              ? t('advice.inRangeWhy', range)
              : p.targetSets
                ? t('advice.tooFewTargetWhy', {
                    ...range,
                    done: p.reps.length,
                    target: p.targetSets,
                  })
                : t('advice.tooFewWhy', { ...range, done: p.reps.length });
        return { title, why: why + note };
      },
      stall: (s) => ({
        title: t('stall.title'),
        why: t('stall.why', {
          sessions: s.sessionsSince,
          days: s.daysSince,
          best: kg(s.bestKg),
          date: day(s.bestDay),
        }),
        action:
          s.suggestion === 'variation'
            ? t('stall.variation')
            : s.deloadKg !== null
              ? t('stall.deload', { kg: format.decimal(s.deloadKg, 2) })
              : t('stall.deloadGeneric'),
      }),
      record: (r, loadType) => {
        const v = { value: kg(r.value), previous: kg(r.previous) };
        switch (r.kind) {
          case 'max_load':
            return t(
              loadType === 'assisted'
                ? 'pr.max_load_assisted'
                : loadType === 'bodyweight_plus'
                  ? 'pr.max_load_added'
                  : 'pr.max_load',
              v,
            );
          case 'reps_at_load':
            return t('pr.reps_at_load', {
              value: String(r.value),
              previous: String(r.previous),
              load: text.load(loadType, r.loadKg),
            });
          case 'e1rm':
            return t('pr.e1rm', v);
          case 'session_volume':
            return t('pr.session_volume', {
              value: format.number(r.value),
              previous: format.number(r.previous),
            });
        }
      },
    };
  }, [t, format, text]);
}
