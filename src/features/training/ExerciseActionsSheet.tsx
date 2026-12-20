import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRepos } from '@/db/react';
import { useToastStore } from '@/state/toast';
import { Button } from '@/ui/Button';
import { Section, SwitchRow } from '@/ui/ListRow';
import { Sheet } from '@/ui/Sheet';
import { TextField } from '@/ui/TextField';

/** Per-exercise options during a workout: notes, superset, order, plates, remove (with Undo). */
export function ExerciseActionsSheet({
  itemId,
  name,
  notes,
  inSuperset,
  isFirst,
  isLast,
  showPlates,
  onPlates,
  onClose,
}: {
  itemId: string;
  name: string;
  notes: string | null;
  inSuperset: boolean;
  isFirst: boolean;
  isLast: boolean;
  showPlates: boolean;
  onPlates: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(['training', 'common']);
  const repos = useRepos();
  const showToast = useToastStore((s) => s.show);
  const [text, setText] = useState(notes ?? '');

  const close = () => {
    if (text.trim() !== (notes ?? '')) repos.workouts.updateExercise(itemId, { notes: text });
    onClose();
  };

  return (
    <Sheet visible title={name} onClose={close} testID="exercise-sheet">
      <TextField
        testID="exercise-notes"
        label={t('exercise.notes', { name })}
        value={text}
        onChange={setText}
        multiline
        maxLength={1000}
      />
      {isFirst ? null : (
        <Section>
          <SwitchRow
            testID="exercise-superset"
            label={t('item.superset')}
            description={t('item.supersetHint')}
            value={inSuperset}
            onChange={(on) => repos.workouts.setSupersetWithPrevious(itemId, on)}
          />
        </Section>
      )}
      {showPlates ? (
        <Button
          variant="secondary"
          icon="calculator-outline"
          label={t('exercise.plates')}
          onPress={() => {
            close();
            onPlates();
          }}
        />
      ) : null}
      {isFirst ? null : (
        <Button
          variant="secondary"
          icon="arrow-up"
          label={t('exercise.moveUp')}
          onPress={() => repos.workouts.moveExercise(itemId, -1)}
        />
      )}
      {isLast ? null : (
        <Button
          variant="secondary"
          icon="arrow-down"
          label={t('exercise.moveDown')}
          onPress={() => repos.workouts.moveExercise(itemId, 1)}
        />
      )}
      <Button
        testID="exercise-remove"
        variant="danger"
        icon="trash-outline"
        label={t('exercise.remove')}
        onPress={() => {
          onClose();
          repos.workouts.removeExercise(itemId);
          showToast(t('exercise.removed', { name }), {
            label: t('common:actions.undo'),
            onPress: () => repos.workouts.restoreExercise(itemId),
          });
        }}
      />
    </Sheet>
  );
}
