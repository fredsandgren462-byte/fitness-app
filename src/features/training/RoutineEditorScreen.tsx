import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useRepos, type Exercise, type RoutineItem } from '@/db/react';
import { defaultRestS, REST_LIMITS_S, ROUTINE_LIMITS } from '@/domain/training/constants';
import { supersetLabels } from '@/domain/training/supersets';
import { fieldsFor } from '@/domain/training/types';
import { ensureNotificationPermission } from '@/services/notifications';
import { useToastStore } from '@/state/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Section, SwitchRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';
import { ValueStepper } from '@/ui/ValueStepper';
import { useSettings } from '../profile/hooks';
import {
  useActiveWorkout,
  useExerciseMap,
  useExerciseName,
  useRoutine,
  useRoutineItems,
} from './hooks';

function ItemEditor({
  item,
  exercise,
  name,
  label,
  joined,
  isFirst,
  isLast,
}: {
  item: RoutineItem;
  exercise: Exercise | undefined;
  name: string;
  label: string | null;
  joined: boolean;
  isFirst: boolean;
  isLast: boolean;
}) {
  const { t } = useTranslation(['training', 'common']);
  const { spacing } = useTheme();
  const repos = useRepos();
  const settings = useSettings();
  const showToast = useToastStore((s) => s.show);
  const usesReps = exercise ? fieldsFor(exercise.loadType).reps : true;
  const fallbackRest = exercise
    ? (exercise.defaultRestS ?? defaultRestS(exercise.pattern, settings))
    : settings.restCompoundS;
  const update = (patch: Parameters<typeof repos.routines.updateItem>[1]) =>
    repos.routines.updateItem(item.id, patch);

  return (
    <Card testID={`item-${item.id}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <View style={{ flex: 1 }}>
          {label ? (
            <AppText variant="caption" color="primaryText">
              {t('item.supersetLabel', { label })}
            </AppText>
          ) : null}
          <AppText variant="bodyStrong" accessibilityRole="header">
            {name}
          </AppText>
        </View>
        {isFirst ? null : (
          <IconButton
            icon="arrow-up"
            label={t('item.moveUp', { name })}
            onPress={() => repos.routines.moveItem(item.id, -1)}
          />
        )}
        {isLast ? null : (
          <IconButton
            icon="arrow-down"
            label={t('item.moveDown', { name })}
            onPress={() => repos.routines.moveItem(item.id, 1)}
          />
        )}
        <IconButton
          testID={`remove-${item.id}`}
          icon="trash-outline"
          color="danger"
          label={t('item.remove', { name })}
          onPress={() => {
            repos.routines.removeItem(item.id);
            showToast(t('item.removed', { name }), {
              label: t('common:actions.undo'),
              onPress: () => repos.routines.restoreItem(item.id),
            });
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <ValueStepper
          testID={`sets-${item.id}`}
          label={t('item.sets')}
          value={item.targetSets}
          onChange={(v) => v !== null && update({ targetSets: v })}
          step={1}
          min={ROUTINE_LIMITS.targetSets.min}
          max={ROUTINE_LIMITS.targetSets.max}
        />
        <ValueStepper
          testID={`rest-${item.id}`}
          label={t('item.rest')}
          unit={t('units.s')}
          value={item.restS}
          placeholder={String(fallbackRest)}
          onChange={(restS) => update({ restS })}
          step={REST_LIMITS_S.step}
          min={REST_LIMITS_S.min}
          max={REST_LIMITS_S.max}
          emptyBase={fallbackRest}
        />
      </View>
      {usesReps ? (
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <ValueStepper
            testID={`repmin-${item.id}`}
            label={t('item.repMin')}
            value={item.repMin}
            onChange={(repMin) => update({ repMin })}
            step={1}
            min={ROUTINE_LIMITS.reps.min}
            max={ROUTINE_LIMITS.reps.max}
          />
          <ValueStepper
            testID={`repmax-${item.id}`}
            label={t('item.repMax')}
            value={item.repMax}
            onChange={(repMax) => update({ repMax })}
            step={1}
            min={ROUTINE_LIMITS.reps.min}
            max={ROUTINE_LIMITS.reps.max}
          />
        </View>
      ) : null}
      {isFirst ? null : (
        <Section>
          <SwitchRow
            testID={`superset-${item.id}`}
            label={t('item.superset')}
            description={t('item.supersetHint')}
            value={joined}
            onChange={(on) => repos.routines.setSupersetWithPrevious(item.id, on)}
          />
        </Section>
      )}
    </Card>
  );
}

/** Edit one routine (a training day): its exercises, sets, rep ranges, rest and supersets. */
export function RoutineEditorScreen({ routineId }: { routineId: string }) {
  const { t } = useTranslation(['training', 'common']);
  const { spacing } = useTheme();
  const router = useRouter();
  const repos = useRepos();
  const showToast = useToastStore((s) => s.show);
  const routine = useRoutine(routineId);
  const items = useRoutineItems(routineId);
  const active = useActiveWorkout();
  const exercises = useExerciseMap(items.map((i) => i.exerciseId));
  const nameOf = useExerciseName();
  const labels = supersetLabels(items);
  const [name, setName] = useState(routine?.name ?? '');

  if (!routine) {
    return (
      <Screen>
        <EmptyState
          icon="list-outline"
          title={t('routines.deleted')}
          action={{ label: t('common:actions.back'), onPress: () => router.back() }}
        />
      </Screen>
    );
  }

  const saveName = () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== routine.name) repos.routines.update(routine.id, { name: trimmed });
    else setName(routine.name);
  };
  const start = () => {
    saveName();
    repos.workouts.start({ routineId: routine.id });
    router.replace('/workout');
    void ensureNotificationPermission();
  };

  return (
    <Screen
      footer={
        items.length > 0 && !active ? (
          <Button
            testID="routine-start"
            icon="play"
            label={t('start.routine', { name: routine.name })}
            onPress={start}
          />
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: routine.name }} />
      <TextField
        testID="routine-name"
        label={t('routines.name')}
        value={name}
        onChange={setName}
        onBlur={saveName}
        onSubmitEditing={saveName}
        returnKeyType="done"
        maxLength={60}
      />
      {items.length === 0 ? (
        <EmptyState
          icon="barbell-outline"
          title={t('routines.itemsEmptyTitle')}
          body={t('routines.itemsEmptyBody')}
        />
      ) : (
        <View style={{ gap: spacing.md }}>
          {items.map((item, index) => {
            const exercise = exercises.get(item.exerciseId);
            return (
              <ItemEditor
                key={item.id}
                item={item}
                exercise={exercise}
                name={nameOf(exercise)}
                label={labels[index] ?? null}
                joined={
                  item.supersetGroup !== null &&
                  items[index - 1]?.supersetGroup === item.supersetGroup
                }
                isFirst={index === 0}
                isLast={index === items.length - 1}
              />
            );
          })}
        </View>
      )}
      <Button
        testID="routine-add"
        variant="secondary"
        icon="add"
        label={t('routines.addExercise')}
        onPress={() => router.push(`/exercises/pick?to=routine&id=${routine.id}`)}
      />
      <Button
        testID="routine-delete"
        variant="danger"
        icon="trash-outline"
        label={t('routines.delete')}
        onPress={() => {
          repos.routines.remove(routine.id);
          router.back();
          showToast(t('routines.deleted'), {
            label: t('common:actions.undo'),
            onPress: () => repos.routines.restore(routine.id),
          });
        }}
      />
    </Screen>
  );
}
