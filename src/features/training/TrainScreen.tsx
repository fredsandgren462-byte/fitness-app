import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useRepos, type Routine } from '@/db/react';
import type { DayKey } from '@/domain/time/dayKey';
import { ensureNotificationPermission } from '@/services/notifications';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { Icon } from '@/ui/Icon';
import { ListRow, Section } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { VolumeCard } from '../progress/VolumeScreen';
import { useActiveSetCount, useActiveWorkout, useHistory, useRoutines } from './hooks';

/** Card shown on Train and Today while a workout is in progress. */
export function ActiveWorkoutCard() {
  const { t } = useTranslation('training');
  const router = useRouter();
  const active = useActiveWorkout();
  const sets = useActiveSetCount();
  if (!active) return null;
  return (
    <Card testID="active-workout">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="pulse" color="primaryText" />
        <AppText variant="label">{t('inProgress.title')}</AppText>
      </View>
      <AppText variant="title">{active.title ?? t('workout.freestyle')}</AppText>
      <AppText color="textMuted">{t('inProgress.sets', { count: sets })}</AppText>
      <Button
        testID="resume-workout"
        icon="play"
        label={t('inProgress.resume')}
        onPress={() => router.push('/workout')}
      />
    </Card>
  );
}

function RoutineRow({
  routine,
  canStart,
  onStart,
}: {
  routine: Routine;
  canStart: boolean;
  onStart: () => void;
}) {
  const { t } = useTranslation(['training', 'common']);
  const router = useRouter();
  const { colors, spacing } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        paddingRight: spacing.sm,
      }}
    >
      <Pressable
        testID={`routine-${routine.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${t('routines.edit', { name: routine.name })}, ${t('routines.exercises', { count: routine.exerciseCount })}`}
        onPress={() => router.push(`/routines/${routine.id}`)}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: CONTROL_HEIGHT,
          justifyContent: 'center',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
        })}
      >
        <AppText variant="bodyStrong">{routine.name}</AppText>
        <AppText variant="caption" color="textMuted">
          {t('routines.exercises', { count: routine.exerciseCount })}
        </AppText>
      </Pressable>
      <Button
        testID={`start-${routine.id}`}
        variant="secondary"
        icon="play"
        label={t('common:actions.start')}
        accessibilityLabel={t('start.routine', { name: routine.name })}
        disabled={!canStart}
        onPress={onStart}
      />
    </View>
  );
}

export function TrainScreen() {
  const { t } = useTranslation(['training', 'common']);
  const router = useRouter();
  const repos = useRepos();
  const active = useActiveWorkout();
  const routines = useRoutines();

  const start = (routineId: string | null) => {
    repos.workouts.start({ routineId });
    router.push('/workout');
    // Ask for rest alerts at the moment they make sense (not on first launch).
    void ensureNotificationPermission();
  };
  const newRoutine = () => {
    const r = repos.routines.create(t('routines.defaultName', { n: routines.length + 1 }));
    router.push(`/routines/${r.id}`);
  };

  return (
    <Screen>
      <AppText variant="headline">{t('title')}</AppText>

      {active ? (
        <ActiveWorkoutCard />
      ) : (
        <Button
          testID="start-empty"
          icon="add-circle-outline"
          label={t('start.empty')}
          onPress={() => start(null)}
        />
      )}

      {routines.length === 0 ? (
        <EmptyState
          icon="list-outline"
          title={t('routines.emptyTitle')}
          body={t('routines.emptyBody')}
          action={{ label: t('routines.new'), onPress: newRoutine }}
        />
      ) : (
        <>
          <Section title={t('routines.title')}>
            {routines.map((r) => (
              <RoutineRow key={r.id} routine={r} canStart={!active} onStart={() => start(r.id)} />
            ))}
          </Section>
          <Button
            testID="new-routine"
            variant="ghost"
            icon="add"
            label={t('routines.new')}
            onPress={newRoutine}
          />
        </>
      )}

      <VolumeCard />

      <Section>
        <ListRow
          testID="row-history"
          icon="time-outline"
          label={t('links.history')}
          onPress={() => router.push('/history')}
        />
        <ListRow
          testID="row-exercises"
          icon="barbell-outline"
          label={t('links.exercises')}
          onPress={() => router.push('/exercises')}
        />
        <ListRow
          testID="row-training-settings"
          icon="options-outline"
          label={t('links.settings')}
          onPress={() => router.push('/settings/training')}
        />
      </Section>
    </Screen>
  );
}

/** Today's workout at a glance: in progress, done today (tap to open), or a way to start. */
export function TodayWorkoutCard({ today }: { today: DayKey }) {
  const { t } = useTranslation(['today', 'training']);
  const router = useRouter();
  const active = useActiveWorkout();
  const done = useHistory().filter((w) => w.dayKey === today);
  if (active) return <ActiveWorkoutCard />;
  return (
    <Card testID="today-workout">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="barbell-outline" color="textMuted" />
        <AppText variant="label">{t('workout.title')}</AppText>
      </View>
      {done.length === 0 ? (
        <>
          <AppText color="textMuted">{t('workout.empty')}</AppText>
          <Button
            testID="today-start"
            variant="secondary"
            icon="play"
            label={t('workout.go')}
            onPress={() => router.push('/train')}
          />
        </>
      ) : (
        done.map((w) => (
          <ListRow
            key={w.id}
            icon="checkmark-circle-outline"
            label={w.title ?? t('training:workout.freestyle')}
            value={t('training:history.sets', { count: w.setCount })}
            onPress={() => router.push(`/history/${w.id}`)}
          />
        ))
      )}
    </Card>
  );
}
