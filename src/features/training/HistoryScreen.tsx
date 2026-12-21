import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRepos, type WorkoutSummary } from '@/db/react';
import { formatClock } from '@/domain/training/rest';
import { toLocalDateTime } from '@/domain/time/localTime';
import { useFormat } from '@/i18n';
import { useToastStore } from '@/state/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { Icon } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { useRecordSetIds, useWorkoutRecords } from '../progress/hooks';
import { useProgressText } from '../progress/text';
import { useSettings } from '../profile/hooks';
import { ExerciseCard } from './ExerciseCard';
import { useExerciseMap, useExerciseName, useHistory, useWorkoutDetail } from './hooks';

const minutes = (startedAt: number, endedAt: number) =>
  Math.max(1, Math.round((endedAt - startedAt) / 60000));

function HistoryRow({ w, onPress }: { w: WorkoutSummary; onPress: () => void }) {
  const { t } = useTranslation(['training', 'progress']);
  const format = useFormat();
  const { colors, spacing } = useTheme();
  const title = w.title ?? t('workout.freestyle');
  const detail = [
    t('history.exercises', { count: w.exerciseCount }),
    t('history.sets', { count: w.setCount }),
    t('history.minutes', { value: minutes(w.startedAt, w.endedAt) }),
  ].join(' · ');
  const records = w.prCount > 0 ? t('progress:pr.count', { count: w.prCount }) : null;
  const day = format.day(w.dayKey);
  return (
    <Pressable
      testID={`history-${w.id}`}
      accessibilityRole="button"
      accessibilityLabel={[title, day, detail, records].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: CONTROL_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
      })}
    >
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color="textMuted">
          {day}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {detail}
        </AppText>
      </View>
      {records ? (
        <View
          testID={`history-${w.id}-records`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xxs }}
        >
          <Icon name="trophy-outline" color="warning" size={16} />
          <AppText variant="caption" color="warning">
            {records}
          </AppText>
        </View>
      ) : null}
      <Icon name="chevron-forward" color="textMuted" size={18} />
    </Pressable>
  );
}

/** Finished workouts, newest first (virtualized: this list only grows). */
export function HistoryScreen() {
  const { t } = useTranslation('training');
  const { colors } = useTheme();
  const router = useRouter();
  const history = useHistory();
  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        testID="history-list"
        data={history}
        keyExtractor={(w) => w.id}
        renderItem={({ item }) => (
          <HistoryRow w={item} onPress={() => router.push(`/history/${item.id}`)} />
        )}
        ItemSeparatorComponent={() => (
          <View style={{ height: 1, backgroundColor: colors.border }} />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="time-outline"
            title={t('history.emptyTitle')}
            body={t('history.emptyBody')}
          />
        }
      />
    </SafeAreaView>
  );
}

/** One finished workout: tap a set to fix it; delete the whole workout with Undo. */
export function SessionScreen({ workoutId }: { workoutId: string }) {
  const { t } = useTranslation(['training', 'common', 'progress']);
  const { colors, spacing } = useTheme();
  const format = useFormat();
  const router = useRouter();
  const repos = useRepos();
  const settings = useSettings();
  const showToast = useToastStore((s) => s.show);
  const detail = useWorkoutDetail(workoutId);
  const items = detail?.exercises ?? [];
  const exercises = useExerciseMap(items.map((i) => i.exerciseId));
  const nameOf = useExerciseName();
  const records = useWorkoutRecords(workoutId);
  const recordSetIds = useRecordSetIds(workoutId);
  const progressText = useProgressText();

  if (!detail) {
    return (
      <Screen>
        <EmptyState
          icon="time-outline"
          title={t('history.notFound')}
          action={{ label: t('common:actions.back'), onPress: () => router.back() }}
        />
      </Screen>
    );
  }
  const w = detail.workout;
  // Start time as the clock showed it where the workout happened.
  const start = toLocalDateTime(w.startedAt, w.tzOffsetMin);
  const remove = () => {
    repos.workouts.remove(w.id);
    router.back();
    showToast(t('history.deleted'), {
      label: t('common:actions.undo'),
      onPress: () => repos.workouts.restore(w.id),
    });
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        testID="session-list"
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
        ListHeaderComponent={
          <View style={{ gap: spacing.xxs }}>
            <AppText variant="headline">{w.title ?? t('workout.freestyle')}</AppText>
            <AppText color="textMuted">
              {`${format.day(w.dayKey)} · ${format.time(start.hour, start.minute)}`}
            </AppText>
            {w.endedAt ? (
              <AppText color="textMuted">
                {formatClock(Math.round((w.endedAt - w.startedAt) / 1000))}
              </AppText>
            ) : null}
            {records.length > 0 ? (
              <View testID="session-records" style={{ gap: spacing.xs, marginTop: spacing.md }}>
                <AppText variant="label" accessibilityRole="header">
                  {t('progress:exercise.records')}
                </AppText>
                {records.map((r) => {
                  const ex = exercises.get(r.exerciseId);
                  return (
                    <View key={r.id} style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <Icon name="trophy-outline" color="warning" size={16} />
                      <AppText style={{ flex: 1 }}>
                        {`${nameOf(ex)}: ${progressText.record(r, ex?.loadType ?? 'external')}`}
                      </AppText>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => {
          const exercise = exercises.get(item.exerciseId);
          return (
            <ExerciseCard
              item={item}
              exercise={exercise}
              name={nameOf(exercise)}
              supersetLabel={null}
              joinedWithPrevious={false}
              isFirst={index === 0}
              isLast={index === items.length - 1}
              workout={w}
              settings={settings}
              live={false}
              recordSetIds={recordSetIds}
            />
          );
        }}
        ListFooterComponent={
          <Button
            testID="session-delete"
            variant="danger"
            icon="trash-outline"
            label={t('history.delete')}
            onPress={remove}
          />
        }
      />
    </SafeAreaView>
  );
}
