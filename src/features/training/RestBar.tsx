import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useRepos } from '@/db/react';
import { formatClock, restRemainingS, type RestTimer } from '@/domain/training/rest';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { useNow } from './hooks';

const STEP_S = 15;

/** Countdown pinned to the bottom of the workout. The time is text; the bar is a second cue. */
export function RestBar({ workoutId, rest }: { workoutId: string; rest: RestTimer }) {
  const { t } = useTranslation('training');
  const { colors, radii, spacing } = useTheme();
  const repos = useRepos();
  const now = useNow(500);
  const remaining = restRemainingS(rest, now);
  if (remaining <= 0) return null;
  const time = formatClock(remaining);
  const fraction = rest.durationS > 0 ? Math.min(1, remaining / rest.durationS) : 0;

  return (
    <View
      testID="rest-bar"
      style={{
        backgroundColor: colors.surfaceRaised,
        borderTopWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        gap: spacing.xs,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          accessible
          accessibilityRole="timer"
          accessibilityLabel={t('rest.a11y', { time })}
          style={{ flex: 1 }}
        >
          <AppText variant="caption" color="textMuted">
            {t('rest.label')}
          </AppText>
          <AppText
            variant="title"
            testID="rest-remaining"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {time}
          </AppText>
        </View>
        <IconButton
          testID="rest-less"
          icon="remove-circle-outline"
          label={t('rest.less')}
          onPress={() => repos.workouts.adjustRest(workoutId, -STEP_S)}
        />
        <IconButton
          testID="rest-more"
          icon="add-circle-outline"
          label={t('rest.more')}
          onPress={() => repos.workouts.adjustRest(workoutId, STEP_S)}
        />
        <Button
          testID="rest-skip"
          variant="ghost"
          label={t('rest.skip')}
          onPress={() => repos.workouts.clearRest(workoutId)}
        />
      </View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ height: 4, borderRadius: radii.pill, backgroundColor: colors.border }}
      >
        <View
          style={{
            width: `${fraction * 100}%`,
            height: 4,
            borderRadius: radii.pill,
            backgroundColor: colors.primary,
          }}
        />
      </View>
    </View>
  );
}
