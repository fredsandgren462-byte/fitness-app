import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { GuardrailNote, TargetReason } from '@/domain/energy/targets';
import { useFormat } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { noteText, reasonText } from './explain';

export interface MacroNumbers {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/** Big energy number plus the three macros, each labelled in text (never colour alone). */
export function TargetSummary({ target, title }: { target: MacroNumbers; title?: string }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { spacing } = useTheme();
  const macros = [
    { label: t('macros.protein'), value: target.proteinG },
    { label: t('macros.carbs'), value: target.carbsG },
    { label: t('macros.fat'), value: target.fatG },
  ];
  return (
    <Card testID="target-summary">
      {title ? (
        <AppText variant="label" color="textMuted">
          {title}
        </AppText>
      ) : null}
      <View
        accessible
        accessibilityLabel={`${t('macros.energy')}: ${t('units.kcal', { value: format.number(target.kcal) })}`}
      >
        <AppText variant="number">{format.number(target.kcal)}</AppText>
        <AppText color="textMuted">{t('units.kcalShort')}</AppText>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.lg, flexWrap: 'wrap' }}>
        {macros.map((m) => (
          <View
            key={m.label}
            accessible
            accessibilityLabel={`${m.label}: ${t('units.g', { value: format.number(m.value) })}`}
            style={{ minWidth: 80 }}
          >
            <AppText variant="title">{t('units.g', { value: format.number(m.value) })}</AppText>
            <AppText variant="caption" color="textMuted">
              {m.label}
            </AppText>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function TargetExplanationView({
  reasons,
  notes,
}: {
  reasons: readonly TargetReason[];
  notes: readonly GuardrailNote[];
}) {
  const { t } = useTranslation(['targets', 'common']);
  const format = useFormat();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      {notes.length > 0 ? (
        <Card>
          <AppText variant="label">{t('safety')}</AppText>
          {notes.map((n) => (
            <View key={n.code} style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Icon name="shield-checkmark-outline" color="warning" />
              <AppText style={{ flex: 1 }}>{noteText(t, format, n)}</AppText>
            </View>
          ))}
        </Card>
      ) : null}
      <Card>
        <AppText variant="label">{t('how')}</AppText>
        {reasons.map((r, i) => (
          <View key={r.code} style={{ flexDirection: 'row', gap: spacing.sm }}>
            <AppText color="textMuted">{`${i + 1}.`}</AppText>
            <AppText style={{ flex: 1 }}>{reasonText(t, format, r)}</AppText>
          </View>
        ))}
      </Card>
    </View>
  );
}
