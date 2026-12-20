import { useTranslation } from 'react-i18next';
import { useRepos } from '@/db/react';
import { useFormat } from '@/i18n';
import { useToastStore } from '@/state/toast';

/**
 * Applies a change, recalculates targets, and offers Undo for both (instead of a confirm dialog).
 * `apply` performs the change and returns a function that reverts it.
 */
export function useApplyWithRecalc() {
  const repos = useRepos();
  const { t } = useTranslation();
  const format = useFormat();
  const show = useToastStore((s) => s.show);

  return (apply: () => () => void) => {
    const revert = apply();
    const r = repos.actions.recalculateTargets();
    const undo = {
      label: t('actions.undo'),
      onPress: () => {
        if (r.changed) repos.targets.remove(r.next.id);
        revert();
      },
    };
    if (r.changed) {
      show(
        t('toast.targetsUpdated', {
          from: format.number(r.previous?.kcal ?? r.next.kcal),
          to: format.number(r.next.kcal),
        }),
        undo,
      );
    } else {
      show(t('toast.targetsUnchanged'), undo);
    }
  };
}
