import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useRepos } from '@/db/react';
import { PLATE_OPTIONS_KG, REST_LIMITS_S } from '@/domain/training/constants';
import { PROGRESSION_STEP_LIMITS_KG } from '@/domain/training/progression';
import type { EffortScale } from '@/domain/training/types';
import { useFormat } from '@/i18n';
import { ensureNotificationPermission, notificationsAllowed } from '@/services/notifications';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { ChoiceList } from '@/ui/ChoiceList';
import { MultiChips } from '@/ui/Chips';
import { Screen } from '@/ui/Screen';
import { ValueStepper } from '@/ui/ValueStepper';
import { useSettings } from '../profile/hooks';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="label" color="textMuted" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

export function TrainingSettingsScreen() {
  const { t: tp } = useTranslation('progress');
  const { t } = useTranslation('training');
  const { spacing } = useTheme();
  const format = useFormat();
  const repos = useRepos();
  const settings = useSettings();
  const [alerts, setAlerts] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    void notificationsAllowed().then((ok) => live && setAlerts(ok));
    return () => {
      live = false;
    };
  }, []);

  return (
    <Screen>
      <Group title={t('settings.effort')}>
        <ChoiceList<EffortScale>
          testID="effort-scale"
          value={settings.effortScale}
          onChange={(effortScale) => repos.settings.update({ effortScale })}
          options={[
            {
              value: 'rir',
              label: t('settings.effortRir'),
              description: t('settings.effortRirHint'),
            },
            {
              value: 'rpe',
              label: t('settings.effortRpe'),
              description: t('settings.effortRpeHint'),
            },
          ]}
        />
      </Group>

      <Group title={t('settings.equipment')}>
        <ValueStepper
          testID="bar-kg"
          label={t('settings.bar')}
          unit="kg"
          value={settings.barKg}
          onChange={(barKg) => barKg !== null && repos.settings.update({ barKg })}
          step={2.5}
          min={0}
          max={50}
          decimals
        />
        <AppText variant="caption" color="textMuted">
          {t('settings.plates')}
        </AppText>
        <MultiChips<number>
          testID="plates"
          label={t('settings.plates')}
          values={settings.platesKg}
          onChange={(platesKg) => repos.settings.update({ platesKg })}
          options={PLATE_OPTIONS_KG.map((kg) => ({
            value: kg,
            label: format.decimal(kg, 2),
            a11yLabel: t('settings.plateA11y', { kg: format.decimal(kg, 2) }),
          }))}
        />
      </Group>

      <Group title={t('settings.rest')}>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <ValueStepper
            testID="rest-compound"
            label={t('settings.restCompound')}
            unit={t('units.s')}
            value={settings.restCompoundS}
            onChange={(v) => v !== null && repos.settings.update({ restCompoundS: v })}
            step={REST_LIMITS_S.step}
            min={REST_LIMITS_S.min}
            max={REST_LIMITS_S.max}
          />
          <ValueStepper
            testID="rest-isolation"
            label={t('settings.restIsolation')}
            unit={t('units.s')}
            value={settings.restIsolationS}
            onChange={(v) => v !== null && repos.settings.update({ restIsolationS: v })}
            step={REST_LIMITS_S.step}
            min={REST_LIMITS_S.min}
            max={REST_LIMITS_S.max}
          />
        </View>
        <AppText variant="caption" color="textMuted">
          {t('settings.restHint')}
        </AppText>
      </Group>

      <Group title={tp('settings.steps')}>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <ValueStepper
            testID="step-upper"
            label={tp('settings.upper')}
            unit="kg"
            value={settings.progressionUpperKg}
            onChange={(v) => v !== null && repos.settings.update({ progressionUpperKg: v })}
            step={0.25}
            decimals
            min={PROGRESSION_STEP_LIMITS_KG.min}
            max={PROGRESSION_STEP_LIMITS_KG.max}
          />
          <ValueStepper
            testID="step-lower"
            label={tp('settings.lower')}
            unit="kg"
            value={settings.progressionLowerKg}
            onChange={(v) => v !== null && repos.settings.update({ progressionLowerKg: v })}
            step={0.25}
            decimals
            min={PROGRESSION_STEP_LIMITS_KG.min}
            max={PROGRESSION_STEP_LIMITS_KG.max}
          />
        </View>
        <AppText variant="caption" color="textMuted">
          {tp('settings.stepsHint')}
        </AppText>
      </Group>

      <Group title={t('settings.alerts')}>
        {alerts === null ? null : (
          <AppText testID="alerts-status" color="textMuted">
            {t(alerts ? 'settings.alertsOn' : 'settings.alertsOff')}
          </AppText>
        )}
        {alerts === false ? (
          <Button
            testID="alerts-ask"
            variant="secondary"
            icon="notifications-outline"
            label={t('settings.alertsAsk')}
            onPress={() => void ensureNotificationPermission().then(setAlerts)}
          />
        ) : null}
      </Group>
    </Screen>
  );
}
