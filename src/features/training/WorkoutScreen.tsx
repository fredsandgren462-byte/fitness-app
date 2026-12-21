import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRepos, type Workout } from '@/db/react';
import { formatClock } from '@/domain/training/rest';
import { supersetLabels } from '@/domain/training/supersets';
import { useToastStore } from '@/state/toast';
import { useWorkoutDrafts } from '@/state/workoutDrafts';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { useRecordSetIds } from '../progress/hooks';
import { useSettings } from '../profile/hooks';
import { ExerciseCard } from './ExerciseCard';
import {
  useActiveWorkout,
  useExerciseMap,
  useExerciseName,
  useNow,
  useWorkoutDetail,
} from './hooks';
import { RestBar } from './RestBar';

function Elapsed({ startedAt }: { startedAt: number }) {
  const { t } = useTranslation('training');
  const now = useNow(1000);
  return (
    <AppText color="textMuted" style={{ fontVariant: ['tabular-nums'] }}>
      {t('workout.elapsed', {
        time: formatClock(Math.max(0, Math.floor((now - startedAt) / 1000))),
      })}
    </AppText>
  );
}

function LiveWorkout({ workout }: { workout: Workout }) {
  useKeepAwake();
  const { t } = useTranslation(['training', 'common']);
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const repos = useRepos();
  const settings = useSettings();
  const showToast = useToastStore((s) => s.show);
  const resetDrafts = useWorkoutDrafts((s) => s.reset);
  const detail = useWorkoutDetail(workout.id);
  const items = detail?.exercises ?? [];
  const exercises = useExerciseMap(items.map((i) => i.exerciseId));
  const nameOf = useExerciseName();
  const labels = supersetLabels(items);
  const recordSetIds = useRecordSetIds(workout.id);

  const addExercise = () => router.push(`/exercises/pick?to=workout&id=${workout.id}`);
  const finish = () => {
    const { discarded } = repos.workouts.finish(workout.id);
    resetDrafts();
    router.back();
    showToast(t(discarded ? 'workout.discarded' : 'workout.finished'), {
      label: t('common:actions.undo'),
      onPress: () => {
        try {
          repos.workouts.reopen(workout.id);
        } catch {
          showToast(t('start.busy'));
        }
      },
    });
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
        }}
      >
        <IconButton
          testID="workout-back"
          icon="chevron-down"
          label={t('common:actions.back')}
          onPress={() => router.back()}
        />
        <View style={{ flex: 1 }}>
          <AppText variant="title" numberOfLines={1}>
            {workout.title ?? t('workout.freestyle')}
          </AppText>
          <Elapsed startedAt={workout.startedAt} />
        </View>
        <Button testID="workout-finish" label={t('workout.finish')} onPress={finish} />
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FlatList
          testID="workout-list"
          data={items}
          keyExtractor={(i) => i.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
          renderItem={({ item, index }) => {
            const exercise = exercises.get(item.exerciseId);
            return (
              <ExerciseCard
                item={item}
                exercise={exercise}
                name={nameOf(exercise)}
                supersetLabel={labels[index] ?? null}
                joinedWithPrevious={
                  item.supersetGroup !== null &&
                  items[index - 1]?.supersetGroup === item.supersetGroup
                }
                isFirst={index === 0}
                isLast={index === items.length - 1}
                workout={workout}
                settings={settings}
                live
                recordSetIds={recordSetIds}
              />
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="barbell-outline"
              title={t('workout.emptyTitle')}
              body={t('workout.emptyBody')}
            />
          }
          ListFooterComponent={
            <Button
              testID="workout-add"
              variant="secondary"
              icon="add"
              label={t('workout.addExercise')}
              onPress={addExercise}
            />
          }
        />
        {workout.rest ? <RestBar workoutId={workout.id} rest={workout.rest} /> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** The live workout. Its state is in the database, so it picks up where it was after a force-quit. */
export function WorkoutScreen() {
  const { t } = useTranslation('training');
  const router = useRouter();
  const active = useActiveWorkout();
  if (!active) {
    return (
      <Screen>
        <EmptyState
          icon="barbell-outline"
          title={t('workout.notFound')}
          action={{ label: t('workout.backToTrain'), onPress: () => router.back() }}
        />
      </Screen>
    );
  }
  return <LiveWorkout key={active.id} workout={active} />;
}
