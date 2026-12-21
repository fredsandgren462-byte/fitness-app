import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useRepos, type Exercise, type SetEntry } from '@/db/react';
import { prefillNextSet } from '@/domain/training/prefill';
import {
  isLoggable,
  type EffortScale,
  type LoggedSet,
  type SetValues,
} from '@/domain/training/types';
import { haptics } from '@/services/haptics';
import { useCelebrations } from '@/state/celebrations';
import { useToastStore } from '@/state/toast';
import { useWorkoutDrafts, type SetDraftPatch } from '@/state/workoutDrafts';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { useReduceMotion } from '@/ui/useReduceMotion';
import { useProgressText } from '../progress/text';
import { useSetText } from './format';
import { EffortChips, SetFields, SetTypeChips } from './SetInputs';

const EMPTY: SetDraftPatch = {};

function pick<K extends keyof SetValues>(draft: SetDraftPatch, base: SetValues, key: K) {
  return key in draft ? (draft[key] ?? null) : base[key];
}

/**
 * The next set of one exercise, pre-filled from last time (see prefillNextSet): logging it as
 * suggested is one tap on ✓; changing a value first (−/+ or typing) makes it two.
 */
export function NextSetPanel({
  itemId,
  exercise,
  today,
  previous,
  repMin,
  effortScale,
  barKg,
  progression = null,
}: {
  itemId: string;
  exercise: Exercise;
  today: readonly SetEntry[];
  previous: readonly LoggedSet[];
  repMin: number | null;
  effortScale: EffortScale;
  barKg: number;
  /** A double-progression step to pre-fill working sets with (see suggestProgression). */
  progression?: { loadKg: number; reps: number } | null;
}) {
  const { t } = useTranslation(['training', 'progress']);
  const progressText = useProgressText();
  const celebrate = useCelebrations((s) => s.celebrate);
  // Read while the panel is on screen, so it is known by the time a set is logged.
  const reduceMotion = useReduceMotion();
  const { spacing } = useTheme();
  const repos = useRepos();
  const text = useSetText();
  const showToast = useToastStore((s) => s.show);
  const draft = useWorkoutDrafts((s) => s.drafts[itemId] ?? EMPTY);
  const patch = useWorkoutDrafts((s) => s.patch);
  const clear = useWorkoutDrafts((s) => s.clear);

  const setType = draft.setType ?? 'working';
  const base = prefillNextSet({
    loadType: exercise.loadType,
    today,
    previous,
    repMin,
    setType,
    progression,
  });
  const values: SetValues = {
    loadKg: pick(draft, base, 'loadKg'),
    reps: pick(draft, base, 'reps'),
    durationS: pick(draft, base, 'durationS'),
    distanceM: pick(draft, base, 'distanceM'),
  };
  const effort = (effortScale === 'rir' ? draft.rir : draft.rpe) ?? null;
  const n = today.length + 1;
  const last = today[today.length - 1];

  const log = (set: LoggedSet) => {
    if (!isLoggable(exercise.loadType, set)) {
      showToast(t('set.invalid'));
      return;
    }
    const { set: saved, prs } = repos.workouts.logSet(itemId, {
      setType: set.setType,
      loadKg: set.loadKg,
      reps: set.reps,
      durationS: set.durationS,
      distanceM: set.distanceM,
      rir: set.rir,
      rpe: set.rpe,
    });
    clear(itemId);
    if (prs.length > 0) {
      haptics.record();
      if (!reduceMotion) celebrate(saved.id);
      showToast(
        t('progress:pr.toast', {
          list: prs.map((r) => progressText.record(r, exercise.loadType)).join('; '),
        }),
      );
    } else {
      haptics.setLogged();
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <SetFields
        testID={`next-${itemId}`}
        exercise={exercise}
        values={values}
        onChange={(p) => patch(itemId, p)}
        barKg={barKg}
      />
      <SetTypeChips
        testID={`next-${itemId}-type`}
        value={setType}
        onChange={(v) => patch(itemId, { setType: v })}
      />
      <EffortChips
        testID={`next-${itemId}-effort`}
        scale={effortScale}
        value={effort}
        onChange={(v) => patch(itemId, effortScale === 'rir' ? { rir: v } : { rpe: v })}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Button
            testID={`log-${itemId}`}
            icon="checkmark"
            label={t('set.log', { n })}
            accessibilityLabel={t('set.logA11y', {
              n,
              values: text.values(exercise.loadType, values),
            })}
            onPress={() =>
              log({
                ...values,
                setType,
                rir: effortScale === 'rir' ? effort : null,
                rpe: effortScale === 'rpe' ? effort : null,
              })
            }
          />
        </View>
        {last ? (
          <IconButton
            testID={`repeat-${itemId}`}
            icon="copy-outline"
            label={t('set.repeatA11y', { values: text.values(exercise.loadType, last) })}
            onPress={() =>
              log({
                setType: last.setType,
                loadKg: last.loadKg,
                reps: last.reps,
                durationS: last.durationS,
                distanceM: last.distanceM,
                rir: null,
                rpe: null,
              })
            }
          />
        ) : null}
      </View>
    </View>
  );
}
