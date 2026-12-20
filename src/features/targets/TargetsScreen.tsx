import { useTranslation } from 'react-i18next';
import { useRepos } from '@/db/react';
import { PROTEIN_EVIDENCE_RANGE_G_PER_KG } from '@/domain/energy/constants';
import { PROFILE_LIMITS } from '@/domain/profile/types';
import { useFormat } from '@/i18n';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Section, SwitchRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { Stepper } from '@/ui/Stepper';
import { useCurrentTarget, useSettings } from '../profile/hooks';
import { useApplyWithRecalc } from './hooks';
import { TargetExplanationView, TargetSummary } from './TargetViews';

export function TargetsScreen() {
  const { t } = useTranslation(['targets', 'common']);
  const format = useFormat();
  const repos = useRepos();
  const target = useCurrentTarget();
  const settings = useSettings();
  const applyWithRecalc = useApplyWithRecalc();

  const changeSetting = <K extends 'proteinGPerKg' | 'fatPct' | 'allowBelowBmr'>(
    key: K,
    value: (typeof settings)[K],
  ) =>
    applyWithRecalc(() => {
      const previous = settings[key];
      repos.settings.update({ [key]: value });
      return () => repos.settings.update({ [key]: previous });
    });

  if (!target) {
    return (
      <Screen edges={['left', 'right']}>
        <AppText>{t('noTarget')}</AppText>
      </Screen>
    );
  }

  return (
    <Screen edges={['left', 'right']}>
      <TargetSummary target={target} title={t('current')} />
      <AppText variant="caption" color="textMuted">
        {`${t(`source.${target.source}`)} · ${t('since', { date: format.day(target.effectiveDayKey, 'short') })}`}
      </AppText>
      <TargetExplanationView
        reasons={target.explanation.reasons}
        notes={target.explanation.notes}
      />

      <Section title={t('settingsTitle')}>
        <Card style={{ borderRadius: 0 }}>
          <Stepper
            testID="protein-per-kg"
            label={t('proteinPerKg')}
            value={settings.proteinGPerKg}
            min={PROFILE_LIMITS.proteinGPerKg.min}
            max={PROFILE_LIMITS.proteinGPerKg.max}
            step={0.1}
            format={(v) => t('common:units.gPerKg', { value: format.decimal(v, 1) })}
            onChange={(v) => changeSetting('proteinGPerKg', v)}
            help={t('proteinHelp', {
              min: format.decimal(PROTEIN_EVIDENCE_RANGE_G_PER_KG.min, 1),
              max: format.decimal(PROTEIN_EVIDENCE_RANGE_G_PER_KG.max, 1),
            })}
          />
        </Card>
        <Card style={{ borderRadius: 0 }}>
          <Stepper
            testID="fat-pct"
            label={t('fatPct')}
            value={settings.fatPct}
            min={PROFILE_LIMITS.fatPct.min}
            max={PROFILE_LIMITS.fatPct.max}
            step={5}
            format={(v) => t('common:units.pct', { value: format.decimal(v) })}
            onChange={(v) => changeSetting('fatPct', v)}
            help={t('fatHelp')}
          />
        </Card>
        <SwitchRow
          testID="allow-below-bmr"
          label={t('allowBelowBmr')}
          description={t('allowBelowBmrHelp')}
          value={settings.allowBelowBmr}
          onChange={(v) => changeSetting('allowBelowBmr', v)}
        />
      </Section>
      <Button
        variant="secondary"
        label={t('recalculate')}
        onPress={() => applyWithRecalc(() => () => undefined)}
      />
    </Screen>
  );
}
