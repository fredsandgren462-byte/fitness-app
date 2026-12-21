import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { MUSCLES, type Muscle } from '@/domain/training/types';
import {
  volumeStatus,
  WEEKLY_HARD_SETS,
  type MuscleSets,
  type VolumeStatus,
} from '@/domain/training/volume';
import { addDays, type DayKey } from '@/domain/time/dayKey';
import { useFormat } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorTokens } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { Icon, type IconName } from '@/ui/Icon';
import { IconButton } from '@/ui/IconButton';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { TargetBars, type TargetBarRow } from '@/ui/TargetBars';
import { useWeekRange, useWeekVolume } from './hooks';

const STATUS: Record<VolumeStatus, { icon: IconName; color: keyof ColorTokens }> = {
  below: { icon: 'arrow-down-circle-outline', color: 'warning' },
  within: { icon: 'checkmark-circle-outline', color: 'success' },
  above: { icon: 'arrow-up-circle-outline', color: 'warning' },
};

/** Muscles trained this week, most sets first (library order breaks ties). */
function trained(sets: MuscleSets): { muscle: Muscle; sets: number }[] {
  return MUSCLES.flatMap((muscle) => {
    const n = sets[muscle] ?? 0;
    return n > 0 ? [{ muscle, sets: n }] : [];
  }).sort((a, b) => b.sets - a.sets);
}

export function countByStatus(sets: MuscleSets): Record<VolumeStatus, number> {
  const out = { below: 0, within: 0, above: 0 };
  for (const m of trained(sets)) out[volumeStatus(m.sets)]++;
  return out;
}

/** Weekly hard sets per muscle against the 10–20 range, one week at a time. */
export function VolumeScreen() {
  const { t } = useTranslation(['progress', 'training']);
  const { spacing } = useTheme();
  const format = useFormat();
  const range = useWeekRange();
  const [week, setWeek] = useState<DayKey>(range.current);
  const sets = useWeekVolume(week);
  const rows = trained(sets);
  const canPrev = range.first !== null && week > range.first;
  const canNext = week < range.current;

  const barRows: TargetBarRow[] = rows.map(({ muscle, sets: n }) => {
    const status = volumeStatus(n);
    const label = t(`training:muscle.${muscle}`);
    const value = format.decimal(n, 1);
    return {
      key: muscle,
      label,
      value: n,
      valueText: t('volume.sets', { value }),
      statusText: t(`volume.${status}`),
      statusIcon: STATUS[status].icon,
      statusColor: STATUS[status].color,
      accessibilityLabel: t('volume.rowA11y', {
        muscle: label,
        sets: value,
        status: t(`volume.${status}`),
      }),
    };
  });

  return (
    <Screen edges={['left', 'right']}>
      <AppText color="textMuted">{t('volume.intro')}</AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <IconButton
          testID="week-prev"
          icon="chevron-back"
          label={t('volume.prevWeek')}
          disabled={!canPrev}
          onPress={() => setWeek(addDays(week, -7))}
        />
        <AppText
          testID="week-label"
          variant="bodyStrong"
          align="center"
          accessibilityRole="header"
          style={{ flex: 1 }}
        >
          {week === range.current
            ? t('volume.thisWeek')
            : t('volume.weekOf', { date: format.day(week, 'short') })}
        </AppText>
        <IconButton
          testID="week-next"
          icon="chevron-forward"
          label={t('volume.nextWeek')}
          disabled={!canNext}
          onPress={() => setWeek(addDays(week, 7))}
        />
      </View>
      {rows.length === 0 ? (
        <EmptyState
          icon="barbell-outline"
          title={t('volume.emptyTitle')}
          body={t('volume.emptyBody')}
        />
      ) : (
        <Card>
          <TargetBars
            testID="volume"
            rows={barRows}
            band={WEEKLY_HARD_SETS}
            bandLabel={t('volume.band')}
          />
        </Card>
      )}
    </Screen>
  );
}

/** This week's volume at a glance, on the Train tab. */
export function VolumeCard() {
  const { t } = useTranslation('progress');
  const { spacing } = useTheme();
  const router = useRouter();
  const range = useWeekRange();
  const sets = useWeekVolume(range.current);
  const counts = countByStatus(sets);
  const any = counts.below + counts.within + counts.above > 0;
  return (
    <Card testID="volume-card">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name="stats-chart-outline" color="textMuted" />
        <AppText variant="label" accessibilityRole="header">
          {t('volume.card')}
        </AppText>
      </View>
      <AppText color="textMuted">
        {any ? t('volume.cardSummary', counts) : t('volume.cardEmpty')}
      </AppText>
      <ListRow
        testID="row-volume"
        label={t('volume.open')}
        onPress={() => router.push('/volume')}
      />
    </Card>
  );
}
