import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { ItemAdvice } from '@/db/react';
import type { LoadType } from '@/domain/training/types';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Icon } from '@/ui/Icon';
import { useProgressText } from './text';

/**
 * What to do with this exercise today, and why: the double-progression step (or why to hold) and,
 * if progress has stalled, a deload or variation suggestion. Every line states its rule and numbers.
 */
export function AdviceBlock({
  advice,
  loadType,
  testID,
}: {
  advice: ItemAdvice;
  loadType: LoadType;
  testID?: string;
}) {
  const { t } = useTranslation('progress');
  const { colors, radii, spacing } = useTheme();
  const text = useProgressText();
  const p = advice.progression ? text.advice(advice.progression, loadType) : null;
  const s = advice.stall ? text.stall(advice.stall) : null;
  if (!p && !s) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      {p ? (
        <View
          testID={testID ? `${testID}-progression` : undefined}
          accessible
          accessibilityLabel={t('advice.a11y', { title: p.title, why: p.why })}
          style={{ flexDirection: 'row', gap: spacing.sm }}
        >
          <Icon
            name={advice.progression?.kind === 'increase' ? 'trending-up' : 'repeat'}
            size={18}
            color="primaryText"
          />
          <View style={{ flex: 1 }}>
            <AppText variant="label">{p.title}</AppText>
            <AppText variant="caption" color="textMuted">
              {p.why}
            </AppText>
          </View>
        </View>
      ) : null}
      {s ? (
        <View
          testID={testID ? `${testID}-stall` : undefined}
          accessible
          accessibilityLabel={`${s.title}. ${s.why} ${s.action}`}
          style={{
            flexDirection: 'row',
            gap: spacing.sm,
            padding: spacing.sm,
            borderRadius: radii.sm,
            borderWidth: 1,
            borderColor: colors.warning,
          }}
        >
          <Icon name="pause-circle-outline" size={18} color="warning" />
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText variant="label">{s.title}</AppText>
            <AppText variant="caption" color="textMuted">
              {s.why}
            </AppText>
            <AppText variant="caption">{s.action}</AppText>
          </View>
        </View>
      ) : null}
    </View>
  );
}
