import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, View } from 'react-native';
import { useRepos } from '@/db/react';
import { DEFAULT_FAT_PCT, GOAL_DEFAULTS } from '@/domain/energy/constants';
import { computeTargets } from '@/domain/energy/targets';
import { ageFromBirthYear } from '@/domain/time/dayKey';
import { deviceTimeZone } from '@/services/device';
import { ONBOARDING_STEPS, useOnboardingStore } from '@/state/onboarding';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { ActivityField, AboutFields, GoalFields, TrainingFields } from '../profile/ProfileFields';
import { TargetExplanationView, TargetSummary } from '../targets/TargetViews';
import { draftToProfile, validateStep, type FieldErrors, type StepName } from './validation';

const VALIDATED: Partial<Record<(typeof ONBOARDING_STEPS)[number], StepName>> = {
  about: 'about',
  activity: 'activity',
  goal: 'goal',
  training: 'training',
};

export function OnboardingScreen() {
  const { t } = useTranslation(['onboarding', 'common']);
  const { spacing } = useTheme();
  const router = useRouter();
  const repos = useRepos();
  const { stepIndex, draft, update, next, back, reset } = useOnboardingStore();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const step = ONBOARDING_STEPS[stepIndex] ?? 'welcome';
  const today = repos.settings.today();
  const currentYear = Number(today.slice(0, 4));
  const total = ONBOARDING_STEPS.length - 1;

  useEffect(() => {
    if (stepIndex > 0)
      AccessibilityInfo.announceForAccessibility(
        t('common:a11y.stepOf', { current: stepIndex, total }),
      );
  }, [stepIndex, t, total]);

  const preview = useMemo(() => {
    if (step !== 'review') return null;
    const valid = draftToProfile(draft, currentYear);
    if (!valid) return null;
    const p = valid.profile;
    return computeTargets({
      sex: p.sex,
      ageYears: ageFromBirthYear(p.birthYear, today),
      heightCm: p.heightCm,
      weightKg: valid.weightKg,
      activityLevel: p.activityLevel,
      goal: p.goal,
      ratePctPerWeek: p.ratePctPerWeek,
      proteinGPerKg: GOAL_DEFAULTS[p.goal].proteinGPerKg,
      fatPct: DEFAULT_FAT_PCT,
      allowBelowBmr: false,
    });
  }, [step, draft, currentYear, today]);

  const onContinue = () => {
    const name = VALIDATED[step];
    if (name) {
      const e = validateStep(name, draft, currentYear);
      setErrors(e);
      if (Object.keys(e).length > 0) return;
    }
    next();
  };

  const onBack = () => {
    setErrors({});
    back();
  };

  const onFinish = () => {
    const valid = draftToProfile(draft, currentYear);
    if (!valid) return;
    setSaving(true);
    repos.actions.completeOnboarding({ ...valid, timeZone: deviceTimeZone() });
    reset();
    router.replace('/');
  };

  const footer =
    step === 'welcome' ? (
      <Button testID="onboarding-start" label={t('common:actions.getStarted')} onPress={next} />
    ) : (
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Button
            testID="onboarding-back"
            variant="secondary"
            label={t('common:actions.back')}
            onPress={onBack}
          />
        </View>
        <View style={{ flex: 2 }}>
          {step === 'review' ? (
            <Button
              testID="onboarding-finish"
              label={t('common:actions.start')}
              onPress={onFinish}
              loading={saving}
              disabled={!preview}
            />
          ) : (
            <Button
              testID="onboarding-continue"
              label={t('common:actions.continue')}
              onPress={onContinue}
            />
          )}
        </View>
      </View>
    );

  return (
    <Screen footer={footer}>
      {step === 'welcome' ? (
        <View style={{ gap: spacing.lg, paddingTop: spacing.xxl }}>
          <Icon name="barbell-outline" size={56} color="primaryText" />
          <AppText variant="headline">{t('welcome.title')}</AppText>
          <AppText>{t('welcome.body')}</AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Icon name="lock-closed-outline" color="textMuted" />
            <AppText color="textMuted" style={{ flex: 1 }}>
              {t('welcome.privacy')}
            </AppText>
          </View>
          <AppText variant="caption" color="textMuted">
            {t('common:notMedicalAdvice')}
          </AppText>
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color="textMuted">
            {t('common:a11y.stepOf', { current: stepIndex, total })}
          </AppText>
          <AppText variant="headline">
            {t(
              step === 'about'
                ? 'about.title'
                : step === 'activity'
                  ? 'activity.title'
                  : step === 'goal'
                    ? 'goal.title'
                    : step === 'training'
                      ? 'training.title'
                      : 'review.title',
            )}
          </AppText>
          {step === 'about' || step === 'activity' || step === 'review' ? (
            <AppText color="textMuted">
              {t(
                step === 'about'
                  ? 'about.subtitle'
                  : step === 'activity'
                    ? 'activity.subtitle'
                    : 'review.subtitle',
              )}
            </AppText>
          ) : null}
        </View>
      )}

      {step === 'about' ? <AboutFields draft={draft} errors={errors} onChange={update} /> : null}
      {step === 'activity' ? (
        <ActivityField draft={draft} errors={errors} onChange={update} />
      ) : null}
      {step === 'goal' ? <GoalFields draft={draft} errors={errors} onChange={update} /> : null}
      {step === 'training' ? (
        <TrainingFields draft={draft} errors={errors} onChange={update} />
      ) : null}
      {step === 'review' && preview ? (
        <View style={{ gap: spacing.lg }}>
          <TargetSummary target={preview} />
          <TargetExplanationView reasons={preview.reasons} notes={preview.notes} />
          <AppText variant="caption" color="textMuted">
            {t('review.editLater')}
          </AppText>
        </View>
      ) : null}
    </Screen>
  );
}
