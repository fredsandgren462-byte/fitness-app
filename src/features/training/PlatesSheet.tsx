import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { plateLoadout } from '@/domain/training/plates';
import { SET_LIMITS } from '@/domain/training/constants';
import { useFormat } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Sheet } from '@/ui/Sheet';
import { ValueStepper } from '@/ui/ValueStepper';

/** What to put on each side of the bar for a target weight, with the plates in Training settings. */
export function PlatesSheet({
  initialKg,
  barKg,
  platesKg,
  onClose,
}: {
  initialKg: number | null;
  barKg: number;
  platesKg: readonly number[];
  onClose: () => void;
}) {
  const { t } = useTranslation('training');
  const { spacing } = useTheme();
  const format = useFormat();
  const kg = (v: number) => format.decimal(v, 2);
  const [target, setTarget] = useState<number | null>(initialKg ?? barKg);
  const result = target === null ? null : plateLoadout(target, barKg, platesKg);

  return (
    <Sheet visible title={t('plates.title')} onClose={onClose} testID="plates-sheet">
      <ValueStepper
        testID="plates-target"
        label={t('plates.target')}
        unit="kg"
        value={target}
        onChange={setTarget}
        step={2.5}
        min={0}
        max={SET_LIMITS.loadKg.max}
        decimals
      />
      <AppText color="textMuted">{t('plates.bar', { kg: kg(barKg) })}</AppText>
      {result ? (
        <View style={{ gap: spacing.xs }} testID="plates-result">
          {result.belowBar ? (
            <AppText>{t('plates.belowBar', { kg: kg(barKg) })}</AppText>
          ) : result.perSide.length === 0 ? (
            <AppText>{t('plates.barOnly')}</AppText>
          ) : (
            <>
              <AppText variant="label">{t('plates.perSide')}</AppText>
              {result.perSide.map((p) => (
                <AppText key={p.plateKg} variant="title">
                  {t('plates.plate', { count: p.count, kg: kg(p.plateKg) })}
                </AppText>
              ))}
            </>
          )}
          {!result.belowBar && !result.exact ? (
            <AppText color="warning">
              {t('plates.closest', { kg: kg(result.totalKg), short: kg(result.shortByKg) })}
            </AppText>
          ) : null}
        </View>
      ) : null}
      <AppText variant="caption" color="textMuted">
        {t('plates.change')}
      </AppText>
    </Sheet>
  );
}
