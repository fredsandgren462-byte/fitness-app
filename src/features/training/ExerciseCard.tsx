import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import type { AppSettings, Exercise, SetEntry, Workout, WorkoutDetail } from '@/db/react';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TAP_TARGET } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { IconButton } from '@/ui/IconButton';
import { ExerciseActionsSheet } from './ExerciseActionsSheet';
import { useSetText, type SetText } from './format';
import { usePreviousSession } from './hooks';
import { NextSetPanel } from './NextSetPanel';
import { PlatesSheet } from './PlatesSheet';
import { isBarLoaded } from './SetInputs';
import { SetEditSheet } from './SetEditSheet';

export type WorkoutItem = WorkoutDetail['exercises'][number];

function SetRow({
  set,
  n,
  exercise,
  settings,
  text,
  onPress,
}: {
  set: SetEntry;
  n: number;
  exercise: Exercise;
  settings: AppSettings;
  text: SetText;
  onPress: () => void;
}) {
  const { t } = useTranslation('training');
  const { colors, radii, spacing } = useTheme();
  const values = text.values(exercise.loadType, set);
  const badge = text.typeBadge(set.setType);
  const effort = text.effort(set, settings.effortScale);
  const spoken = [values, set.setType === 'working' ? null : t(`setType.${set.setType}`), effort]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressable
      testID={`set-row-${set.id}`}
      accessibilityRole="button"
      accessibilityLabel={t('set.editA11y', { n, values: spoken })}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TAP_TARGET,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.sm,
        borderRadius: radii.sm,
        backgroundColor: pressed ? colors.surfaceRaised : 'transparent',
      })}
    >
      <AppText variant="label" color="textMuted" style={{ minWidth: 24 }}>
        {badge ?? String(n)}
      </AppText>
      <AppText style={{ flex: 1 }}>{values}</AppText>
      {effort ? (
        <AppText variant="caption" color="textMuted">
          {effort}
        </AppText>
      ) : null}
      {set.notes ? <Icon name="document-text-outline" size={16} color="textMuted" /> : null}
    </Pressable>
  );
}

/**
 * One exercise in a workout: its name, what you did last time, the sets logged so far (tap to
 * edit) and, while the workout is live, the pre-filled next set.
 */
export function ExerciseCard({
  item,
  exercise,
  name,
  supersetLabel,
  joinedWithPrevious,
  isFirst,
  isLast,
  workout,
  settings,
  live,
}: {
  item: WorkoutItem;
  exercise: Exercise | undefined;
  name: string;
  supersetLabel: string | null;
  /** In the same superset as the exercise above. */
  joinedWithPrevious: boolean;
  isFirst: boolean;
  isLast: boolean;
  workout: Pick<Workout, 'id' | 'startedAt'>;
  settings: AppSettings;
  live: boolean;
}) {
  const { t } = useTranslation('training');
  const { colors, radii, spacing } = useTheme();
  const text = useSetText();
  const previous = usePreviousSession(item.exerciseId, workout);
  const [editing, setEditing] = useState<{ set: SetEntry; n: number } | null>(null);
  const [actions, setActions] = useState(false);
  const [plates, setPlates] = useState(false);
  const last = exercise && previous ? text.summary(exercise.loadType, previous.sets) : null;
  const done = item.sets.filter((s) => s.setType !== 'warmup').length;
  const lastLoad = item.sets[item.sets.length - 1]?.loadKg ?? null;

  return (
    <Card testID={`exercise-${item.id}`} style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        {supersetLabel ? (
          <View
            accessible
            accessibilityLabel={t('item.supersetLabel', { label: supersetLabel })}
            style={{
              borderWidth: 1,
              borderColor: colors.primaryText,
              borderRadius: radii.sm,
              paddingHorizontal: spacing.xs,
            }}
          >
            <AppText variant="label" color="primaryText">
              {supersetLabel}
            </AppText>
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong" accessibilityRole="header">
            {name}
          </AppText>
          {item.targetSets ? (
            <AppText variant="caption" color="textMuted">
              {t('exercise.setsDone', { done, target: item.targetSets })}
            </AppText>
          ) : null}
        </View>
        {live && exercise ? (
          <IconButton
            testID={`actions-${item.id}`}
            icon="ellipsis-horizontal"
            label={t('exercise.actions', { name })}
            onPress={() => setActions(true)}
          />
        ) : null}
      </View>

      {exercise ? (
        <AppText testID={`last-${item.id}`} variant="caption" color="textMuted">
          {last ? t('exercise.last', { summary: last }) : live ? t('exercise.lastNone') : null}
        </AppText>
      ) : null}
      {item.notes ? <AppText color="textMuted">{item.notes}</AppText> : null}

      {exercise
        ? item.sets.map((s, i) => (
            <SetRow
              key={s.id}
              set={s}
              n={i + 1}
              exercise={exercise}
              settings={settings}
              text={text}
              onPress={() => setEditing({ set: s, n: i + 1 })}
            />
          ))
        : null}

      {live && exercise ? (
        <NextSetPanel
          itemId={item.id}
          exercise={exercise}
          today={item.sets}
          previous={previous?.sets ?? []}
          repMin={item.repMin}
          effortScale={settings.effortScale}
          barKg={settings.barKg}
        />
      ) : null}

      {editing && exercise ? (
        <SetEditSheet
          key={editing.set.id}
          set={editing.set}
          n={editing.n}
          exercise={exercise}
          effortScale={settings.effortScale}
          barKg={settings.barKg}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {actions && exercise ? (
        <ExerciseActionsSheet
          itemId={item.id}
          name={name}
          notes={item.notes}
          inSuperset={joinedWithPrevious}
          isFirst={isFirst}
          isLast={isLast}
          showPlates={exercise.loadType === 'external' && isBarLoaded(exercise.equipment)}
          onPlates={() => setPlates(true)}
          onClose={() => setActions(false)}
        />
      ) : null}
      {plates ? (
        <PlatesSheet
          initialKg={lastLoad}
          barKg={settings.barKg}
          platesKg={settings.platesKg}
          onClose={() => setPlates(false)}
        />
      ) : null}
    </Card>
  );
}
