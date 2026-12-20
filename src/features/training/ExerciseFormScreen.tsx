import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { customExerciseSchema, useRepos, type CustomExerciseInput } from '@/db/react';
import {
  BODY_REGIONS,
  EQUIPMENT,
  LOAD_TYPES,
  MOVEMENT_PATTERNS,
  MUSCLES,
  type Muscle,
} from '@/domain/training/types';
import { useToastStore } from '@/state/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ChoiceList } from '@/ui/ChoiceList';
import { Chips, MultiChips } from '@/ui/Chips';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';
import type { PickTarget } from './ExercisePickerScreen';
import { useExercise, useExerciseName } from './hooks';

const NEW_EXERCISE: CustomExerciseInput = {
  name: '',
  equipment: 'barbell',
  pattern: 'isolation',
  loadType: 'external',
  region: 'upper',
  primary: [],
  secondary: [],
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="label" color="textMuted" accessibilityRole="header">
        {label}
      </AppText>
      {children}
    </View>
  );
}

/** A built-in exercise: what it is and what it works. Read-only. */
function BuiltInDetail({ id }: { id: string }) {
  const { t } = useTranslation('training');
  const exercise = useExercise(id);
  const nameOf = useExerciseName();
  if (!exercise) return null;
  const muscles = (role: 'primary' | 'secondary') =>
    exercise.muscles
      .filter((m) => m.role === role)
      .map((m) => t(`muscle.${m.muscle}`))
      .join(', ');
  return (
    <Screen>
      <Stack.Screen options={{ title: nameOf(exercise) }} />
      <AppText variant="headline">{nameOf(exercise)}</AppText>
      <Card>
        <AppText>{`${t('custom.equipment')}: ${t(`equipment.${exercise.equipment}`)}`}</AppText>
        <AppText>{`${t('custom.pattern')}: ${t(`pattern.${exercise.pattern}`)}`}</AppText>
        <AppText>{`${t('custom.loadType')}: ${t(`loadType.${exercise.loadType}`)}`}</AppText>
        {muscles('primary') ? (
          <AppText>{`${t('custom.primary')}: ${muscles('primary')}`}</AppText>
        ) : null}
        {muscles('secondary') ? (
          <AppText>{`${t('custom.secondary')}: ${muscles('secondary')}`}</AppText>
        ) : null}
      </Card>
      <AppText color="textMuted">{t('custom.builtIn')}</AppText>
    </Screen>
  );
}

/**
 * Create or edit one of your own exercises. Opened from the picker with a target, the new exercise
 * is added straight to that workout or routine.
 */
export function ExerciseFormScreen({
  exerciseId = null,
  target = null,
  initialName = '',
}: {
  exerciseId?: string | null;
  target?: PickTarget | null;
  initialName?: string;
}) {
  const existing = useExercise(exerciseId);
  if (exerciseId && existing && !existing.isCustom) return <BuiltInDetail id={exerciseId} />;
  if (exerciseId && (!existing || existing.deleted)) return <Missing />;
  return (
    <CustomForm
      key={existing?.id ?? 'new'}
      exerciseId={existing?.id ?? null}
      initial={
        existing
          ? {
              name: existing.name ?? '',
              equipment: existing.equipment,
              pattern: existing.pattern,
              loadType: existing.loadType,
              region: existing.region,
              primary: existing.muscles.filter((m) => m.role === 'primary').map((m) => m.muscle),
              secondary: existing.muscles
                .filter((m) => m.role === 'secondary')
                .map((m) => m.muscle),
            }
          : { ...NEW_EXERCISE, name: initialName }
      }
      target={target}
    />
  );
}

function Missing() {
  const { t } = useTranslation(['training', 'common']);
  const router = useRouter();
  return (
    <Screen>
      <EmptyState
        icon="barbell-outline"
        title={t('exercise.deletedCustom')}
        action={{ label: t('common:actions.back'), onPress: () => router.back() }}
      />
    </Screen>
  );
}

function CustomForm({
  exerciseId,
  initial,
  target,
}: {
  exerciseId: string | null;
  initial: CustomExerciseInput;
  target: PickTarget | null;
}) {
  const { t } = useTranslation(['training', 'common']);
  const router = useRouter();
  const repos = useRepos();
  const showToast = useToastStore((s) => s.show);
  const [form, setForm] = useState<CustomExerciseInput>(initial);
  const [nameError, setNameError] = useState<string | null>(null);
  const set = (patch: Partial<CustomExerciseInput>) => setForm((f) => ({ ...f, ...patch }));
  const primary = form.primary ?? [];
  const secondary = form.secondary ?? [];
  const muscleOptions = MUSCLES.map((m) => ({ value: m, label: t(`muscle.${m}`) }));

  const save = () => {
    const parsed = customExerciseSchema.safeParse(form);
    if (!parsed.success) {
      setNameError(t('custom.nameRequired'));
      return;
    }
    if (exerciseId) {
      repos.exercises.updateCustom(exerciseId, parsed.data);
      showToast(t('common:toast.saved'));
      router.back();
      return;
    }
    const created = repos.exercises.createCustom(parsed.data);
    if (target?.to === 'workout') repos.workouts.addExercise(target.id, created.id);
    if (target?.to === 'routine') repos.routines.addExercise(target.id, created.id);
    // Back past the picker too when the exercise was added to a workout or routine.
    if (target) router.dismiss(2);
    else router.back();
  };
  const remove = () => {
    if (!exerciseId) return;
    repos.exercises.remove(exerciseId);
    router.back();
    showToast(t('custom.deleted', { name: form.name }), {
      label: t('common:actions.undo'),
      onPress: () => repos.exercises.restore(exerciseId),
    });
  };

  return (
    <Screen
      footer={<Button testID="custom-save" label={t('common:actions.save')} onPress={save} />}
    >
      <Stack.Screen options={{ title: t(exerciseId ? 'custom.editTitle' : 'custom.newTitle') }} />
      <TextField
        testID="custom-name"
        label={t('custom.name')}
        value={form.name}
        onChange={(name) => {
          set({ name });
          if (name.trim()) setNameError(null);
        }}
        error={nameError}
        maxLength={80}
        autoFocus={!exerciseId && !initial.name}
      />
      <Field label={t('custom.loadType')}>
        <ChoiceList
          testID="custom-load"
          value={form.loadType}
          onChange={(loadType) => set({ loadType })}
          options={LOAD_TYPES.map((v) => ({ value: v, label: t(`loadType.${v}`) }))}
        />
      </Field>
      <Field label={t('custom.equipment')}>
        <Chips
          testID="custom-equipment"
          label={t('custom.equipment')}
          value={form.equipment}
          onChange={(v) => v && set({ equipment: v })}
          options={EQUIPMENT.map((v) => ({ value: v, label: t(`equipment.${v}`) }))}
        />
      </Field>
      <Field label={t('custom.pattern')}>
        <Chips
          testID="custom-pattern"
          label={t('custom.pattern')}
          value={form.pattern}
          onChange={(v) => v && set({ pattern: v })}
          options={MOVEMENT_PATTERNS.map((v) => ({ value: v, label: t(`pattern.${v}`) }))}
        />
      </Field>
      <Field label={t('custom.region')}>
        <Chips
          testID="custom-region"
          label={t('custom.region')}
          value={form.region}
          onChange={(v) => v && set({ region: v })}
          options={BODY_REGIONS.map((v) => ({ value: v, label: t(`region.${v}`) }))}
        />
      </Field>
      <Field label={t('custom.primary')}>
        <MultiChips<Muscle>
          testID="custom-primary"
          label={t('custom.primary')}
          values={primary}
          onChange={(v) => set({ primary: v, secondary: secondary.filter((m) => !v.includes(m)) })}
          options={muscleOptions}
        />
      </Field>
      <Field label={t('custom.secondary')}>
        <MultiChips<Muscle>
          testID="custom-secondary"
          label={t('custom.secondary')}
          values={secondary}
          onChange={(v) => set({ secondary: v, primary: primary.filter((m) => !v.includes(m)) })}
          options={muscleOptions}
        />
      </Field>
      {exerciseId ? (
        <Button
          testID="custom-delete"
          variant="danger"
          icon="trash-outline"
          label={t('custom.delete')}
          onPress={remove}
        />
      ) : null}
    </Screen>
  );
}
