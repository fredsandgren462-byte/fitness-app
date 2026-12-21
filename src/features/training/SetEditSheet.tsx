import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRepos, type Exercise, type SetEntry } from '@/db/react';
import {
  isLoggable,
  type EffortScale,
  type SetType,
  type SetValues,
} from '@/domain/training/types';
import { useToastStore } from '@/state/toast';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { TextField } from '@/ui/TextField';
import { EffortChips, SetFields, SetTypeChips } from './SetInputs';

/** Fix or delete a logged set (Undo on delete, no confirm dialog). Mount with key={set.id}. */
export function SetEditSheet({
  set,
  n,
  exercise,
  effortScale,
  barKg,
  onClose,
}: {
  set: SetEntry;
  n: number;
  exercise: Exercise;
  effortScale: EffortScale;
  barKg: number;
  onClose: () => void;
}) {
  const { t } = useTranslation(['training', 'common']);
  const repos = useRepos();
  const showToast = useToastStore((s) => s.show);
  const [values, setValues] = useState<SetValues>({
    loadKg: set.loadKg,
    reps: set.reps,
    durationS: set.durationS,
    distanceM: set.distanceM,
  });
  const [setType, setSetType] = useState<SetType>(set.setType);
  const [rir, setRir] = useState(set.rir);
  const [rpe, setRpe] = useState(set.rpe);
  const [notes, setNotes] = useState(set.notes ?? '');
  const valid = isLoggable(exercise.loadType, values);

  const save = () => {
    repos.workouts.updateSet(set.id, {
      ...values,
      setType,
      rir,
      rpe,
      notes: notes.trim() || null,
    });
    onClose();
  };
  const remove = () => {
    repos.workouts.removeSet(set.id);
    onClose();
    showToast(t('set.deleted'), {
      label: t('common:actions.undo'),
      onPress: () => repos.workouts.restoreSet(set.id),
    });
  };

  return (
    <Sheet visible title={t('set.edit', { n })} onClose={onClose} testID="set-sheet">
      <SetFields
        testID="edit"
        exercise={exercise}
        values={values}
        onChange={(p) => setValues((v) => ({ ...v, ...p }))}
        barKg={barKg}
      />
      <SetTypeChips testID="edit-type" value={setType} onChange={setSetType} />
      <EffortChips
        testID="edit-effort"
        scale={effortScale}
        value={effortScale === 'rir' ? rir : rpe}
        onChange={(v) => (effortScale === 'rir' ? setRir(v) : setRpe(v))}
      />
      <TextField
        label={t('set.notes')}
        value={notes}
        onChange={setNotes}
        multiline
        maxLength={500}
      />
      {valid ? null : (
        <AppText color="danger" accessibilityRole="alert">
          {t('set.invalid')}
        </AppText>
      )}
      <Button
        testID="edit-save"
        label={t('common:actions.save')}
        onPress={save}
        disabled={!valid}
      />
      <Button
        testID="edit-delete"
        variant="danger"
        icon="trash-outline"
        label={t('set.delete')}
        onPress={remove}
      />
    </Sheet>
  );
}
