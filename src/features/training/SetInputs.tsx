import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { Exercise } from '@/db/react';
import { defaultIncrementKg, SET_LIMITS } from '@/domain/training/constants';
import {
  fieldsFor,
  type EffortScale,
  type Equipment,
  type SetType,
  type SetValues,
} from '@/domain/training/types';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Chips } from '@/ui/Chips';
import { ValueStepper } from '@/ui/ValueStepper';

const BAR_LOADED: readonly Equipment[] = ['barbell', 'ez_bar', 'trap_bar', 'smith_machine'];
export const isBarLoaded = (e: Equipment) => BAR_LOADED.includes(e);

const L = SET_LIMITS;
const toNull = (n: number | null, f: (n: number) => number) => (n === null ? null : f(n));

/** The measurable fields of a set, chosen by the exercise's load type. */
export function SetFields({
  exercise,
  values,
  onChange,
  barKg,
  testID = 'set',
}: {
  exercise: Pick<Exercise, 'loadType' | 'equipment' | 'incrementKg'>;
  values: SetValues;
  onChange: (patch: Partial<SetValues>) => void;
  barKg: number;
  testID?: string;
}) {
  const { t } = useTranslation('training');
  const { spacing } = useTheme();
  const { loadType, equipment } = exercise;
  const f = fieldsFor(loadType);
  const step = exercise.incrementKg ?? defaultIncrementKg(equipment);
  const loadLabel =
    loadType === 'assisted'
      ? t('set.assist')
      : loadType === 'bodyweight_plus'
        ? t('set.added')
        : t('set.weight');

  return (
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      {f.load ? (
        <ValueStepper
          testID={`${testID}-load`}
          label={loadLabel}
          unit="kg"
          value={values.loadKg}
          onChange={(loadKg) => onChange({ loadKg })}
          step={step}
          min={L.loadKg.min}
          max={L.loadKg.max}
          decimals
          emptyBase={isBarLoaded(equipment) ? barKg : step}
        />
      ) : null}
      {f.reps ? (
        <ValueStepper
          testID={`${testID}-reps`}
          label={t('set.reps')}
          value={values.reps}
          onChange={(reps) => onChange({ reps })}
          step={1}
          min={L.reps.min}
          max={L.reps.max}
        />
      ) : null}
      {f.distance ? (
        <ValueStepper
          testID={`${testID}-distance`}
          label={t('set.distance')}
          unit={t('units.km')}
          value={toNull(values.distanceM, (m) => m / 1000)}
          onChange={(km) => onChange({ distanceM: toNull(km, (v) => Math.round(v * 1000)) })}
          step={0.1}
          min={0}
          max={L.distanceM.max / 1000}
          decimals
        />
      ) : null}
      {f.duration && f.distance ? (
        <ValueStepper
          testID={`${testID}-duration`}
          label={t('set.duration')}
          unit={t('units.min')}
          value={toNull(values.durationS, (s) => Math.round((s / 60) * 100) / 100)}
          onChange={(min) => onChange({ durationS: toNull(min, (v) => Math.round(v * 60)) })}
          step={1}
          min={0}
          max={L.durationS.max / 60}
          decimals
        />
      ) : f.duration ? (
        <ValueStepper
          testID={`${testID}-duration`}
          label={t('set.duration')}
          unit={t('units.s')}
          value={values.durationS}
          onChange={(durationS) => onChange({ durationS })}
          step={5}
          min={L.durationS.min}
          max={L.durationS.max}
        />
      ) : null}
    </View>
  );
}

/** Working is the default (nothing selected); tap a chip to mark a warm-up, drop or failure set. */
export function SetTypeChips({
  value,
  onChange,
  testID = 'set-type',
}: {
  value: SetType;
  onChange: (v: SetType) => void;
  testID?: string;
}) {
  const { t } = useTranslation('training');
  return (
    <Chips<SetType>
      testID={testID}
      label={t('set.type')}
      allowNone
      value={value === 'working' ? null : value}
      onChange={(v) => onChange(v ?? 'working')}
      options={(['warmup', 'drop', 'failure'] as const).map((v) => ({
        value: v,
        label: t(`setType.${v}`),
      }))}
    />
  );
}

const SCALE_OPTIONS: Record<EffortScale, readonly number[]> = {
  rir: [0, 1, 2, 3, 4, 5],
  rpe: [6, 7, 8, 9, 10],
};

/** Optional effort for the set, on the scale chosen in Training settings. */
export function EffortChips({
  scale,
  value,
  onChange,
  testID = 'effort',
}: {
  scale: EffortScale;
  value: number | null;
  onChange: (v: number | null) => void;
  testID?: string;
}) {
  const { t } = useTranslation('training');
  const { spacing } = useTheme();
  const name = t(`effort.${scale}`);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <AppText
        variant="caption"
        color="textMuted"
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {name}
      </AppText>
      <View style={{ flex: 1 }}>
        <Chips<number>
          testID={testID}
          label={name}
          allowNone
          value={value}
          onChange={onChange}
          options={SCALE_OPTIONS[scale].map((v) => ({
            value: v,
            label: String(v),
            a11yLabel: t(scale === 'rir' ? 'effort.rirValue' : 'effort.rpeValue', { value: v }),
          }))}
        />
      </View>
    </View>
  );
}
