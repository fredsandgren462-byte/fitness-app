import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRepos } from '@/db/react';
import { deviceTimeZone } from '@/services/device';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { View } from 'react-native';
import {
  draftToProfile,
  validateStep,
  type FieldErrors,
  type ProfileDraft,
  type StepName,
} from '../onboarding/validation';
import { AboutFields, ActivityField, GoalFields, TrainingFields } from '../profile/ProfileFields';
import { useLatestWeight, useProfile, useToday } from '../profile/hooks';
import { useApplyWithRecalc } from '../targets/hooks';

const STEPS: StepName[] = ['about', 'activity', 'goal', 'training'];
/** Weights closer than this to the latest weigh-in are treated as unchanged (display rounding). */
const WEIGHT_EPSILON_KG = 0.05;

export function ProfileEditScreen() {
  const { t } = useTranslation(['settings', 'onboarding', 'common']);
  const router = useRouter();
  const repos = useRepos();
  const { spacing } = useTheme();
  const profile = useProfile();
  const latest = useLatestWeight();
  const today = useToday();
  const applyWithRecalc = useApplyWithRecalc();
  const currentYear = Number(today.slice(0, 4));

  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  if (!profile) return null;
  const current: ProfileDraft = draft ?? {
    sex: profile.sex,
    birthYear: profile.birthYear,
    heightCm: profile.heightCm,
    weightKg: latest?.weightKg ?? null,
    activityLevel: profile.activityLevel,
    goal: profile.goal,
    ratePctPerWeek: profile.ratePctPerWeek,
    experience: profile.experience,
    dietTags: profile.dietTags,
  };
  const onChange = (patch: Partial<ProfileDraft>) => {
    setDraft({ ...current, ...patch });
    setErrors({});
  };

  const save = () => {
    const all = STEPS.reduce<FieldErrors>(
      (acc, s) => ({ ...acc, ...validateStep(s, current, currentYear) }),
      {},
    );
    const valid = draftToProfile(current, currentYear);
    if (!valid) {
      setErrors(all);
      return;
    }
    const previous = profile;
    applyWithRecalc(() => {
      repos.profile.save({ ...valid.profile, timeZone: deviceTimeZone() });
      const weightChanged =
        !latest || Math.abs(latest.weightKg - valid.weightKg) >= WEIGHT_EPSILON_KG;
      const added = weightChanged ? repos.weights.add({ weightKg: valid.weightKg }) : null;
      return () => {
        if (added) repos.weights.remove(added.id);
        repos.profile.save(previous);
      };
    });
    router.back();
  };

  const hasErrors = Object.keys(errors).length > 0;
  return (
    <Screen
      edges={['left', 'right']}
      footer={<Button testID="save-profile" label={t('common:actions.save')} onPress={save} />}
    >
      {hasErrors ? (
        <AppText color="danger" accessibilityLiveRegion="polite">
          {`⚠︎ ${t('profile.fixErrors')}`}
        </AppText>
      ) : null}
      <View style={{ gap: spacing.xl }}>
        <AboutFields
          draft={current}
          errors={errors}
          onChange={onChange}
          weightHelp={t('profile.weightHelp')}
        />
        <ActivityField draft={current} errors={errors} onChange={onChange} />
        <GoalFields draft={current} errors={errors} onChange={onChange} />
        <TrainingFields draft={current} errors={errors} onChange={onChange} />
      </View>
    </Screen>
  );
}
