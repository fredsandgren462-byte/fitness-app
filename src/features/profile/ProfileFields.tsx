import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { GOAL_DEFAULTS } from '@/domain/energy/constants';
import {
  ACTIVITY_LEVELS,
  DIET_TAGS,
  EXPERIENCE_LEVELS,
  GOALS,
  SEXES,
} from '@/domain/profile/types';
import { roundTo } from '@/domain/units/convert';
import { useFormat } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { ChoiceList, MultiChoiceList } from '@/ui/ChoiceList';
import { NumberField } from '@/ui/NumberField';
import type { FieldError, FieldErrors, ProfileDraft } from '../onboarding/validation';

export interface FieldsProps {
  draft: ProfileDraft;
  errors: FieldErrors;
  onChange: (patch: Partial<ProfileDraft>) => void;
}

function useErrorText() {
  const { t } = useTranslation();
  return (e: FieldError | undefined) => (e ? t(e.key, e.params ?? {}) : null);
}

export function AboutFields({
  draft,
  errors,
  onChange,
  weightHelp,
}: FieldsProps & { weightHelp?: string }) {
  const { t } = useTranslation(['onboarding', 'common']);
  const err = useErrorText();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      <ChoiceList
        testID="sex"
        label={t('about.sex')}
        help={t('about.sexHelp')}
        value={draft.sex}
        onChange={(sex) => onChange({ sex })}
        options={SEXES.map((s) => ({ value: s, label: t(`common:sex.${s}`) }))}
      />
      {errors.sex ? <ErrorLine text={err(errors.sex)} /> : null}
      <NumberField
        testID="birthYear"
        label={t('about.birthYear')}
        value={draft.birthYear}
        decimals={false}
        onChange={(birthYear) => onChange({ birthYear })}
        error={err(errors.birthYear)}
      />
      <NumberField
        testID="height"
        label={t('about.height')}
        unit={t('common:units.cmShort')}
        value={draft.heightCm}
        onChange={(heightCm) => onChange({ heightCm })}
        error={err(errors.heightCm)}
      />
      <NumberField
        testID="weight"
        label={t('about.weight')}
        unit={t('common:units.kgShort')}
        value={draft.weightKg}
        onChange={(weightKg) => onChange({ weightKg })}
        error={err(errors.weightKg)}
        help={weightHelp}
      />
    </View>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
      {`⚠︎ ${text}`}
    </AppText>
  ) : null;
}

export function ActivityField({ draft, errors, onChange }: FieldsProps) {
  const { t } = useTranslation();
  const err = useErrorText();
  return (
    <>
      <ChoiceList
        testID="activity"
        value={draft.activityLevel}
        onChange={(activityLevel) => onChange({ activityLevel })}
        options={ACTIVITY_LEVELS.map((a) => ({
          value: a,
          label: t(`activity.${a}.label`),
          description: t(`activity.${a}.description`),
        }))}
      />
      {errors.activityLevel ? <ErrorLine text={err(errors.activityLevel)} /> : null}
    </>
  );
}

export function GoalFields({ draft, errors, onChange }: FieldsProps) {
  const { t } = useTranslation(['onboarding', 'common']);
  const format = useFormat();
  const err = useErrorText();
  const { spacing } = useTheme();
  const presets = draft.goal ? GOAL_DEFAULTS[draft.goal].ratePresets : [];
  const weight = draft.weightKg;
  return (
    <View style={{ gap: spacing.lg }}>
      <ChoiceList
        testID="goal"
        value={draft.goal}
        onChange={(goal) => onChange({ goal, ratePctPerWeek: GOAL_DEFAULTS[goal].ratePctPerWeek })}
        options={GOALS.map((g) => ({
          value: g,
          label: t(`common:goal.${g}.label`),
          description: t(`common:goal.${g}.description`),
        }))}
      />
      {errors.goal ? <ErrorLine text={err(errors.goal)} /> : null}
      {presets.length > 1 ? (
        <ChoiceList
          testID="rate"
          label={t('goal.rateTitle')}
          help={t('goal.rateHelp')}
          value={draft.ratePctPerWeek}
          onChange={(ratePctPerWeek) => onChange({ ratePctPerWeek })}
          options={presets.map((p) => ({
            value: p,
            label:
              p === 0
                ? t('common:rate.maintain')
                : t('common:rate.perWeek', { pct: format.decimal(Math.abs(p), 2) }),
            description:
              p !== 0 && weight
                ? t('common:rate.approxKg', {
                    kg: format.decimal(roundTo((Math.abs(p) / 100) * weight, 0.05), 2),
                  })
                : undefined,
          }))}
        />
      ) : null}
      {errors.ratePctPerWeek ? <ErrorLine text={err(errors.ratePctPerWeek)} /> : null}
    </View>
  );
}

export function TrainingFields({ draft, errors, onChange }: FieldsProps) {
  const { t } = useTranslation(['onboarding', 'common']);
  const err = useErrorText();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xl }}>
      <ChoiceList
        testID="experience"
        label={t('training.experience')}
        value={draft.experience}
        onChange={(experience) => onChange({ experience })}
        options={EXPERIENCE_LEVELS.map((x) => ({
          value: x,
          label: t(`common:experience.${x}.label`),
          description: t(`common:experience.${x}.description`),
        }))}
      />
      {errors.experience ? <ErrorLine text={err(errors.experience)} /> : null}
      <MultiChoiceList
        testID="diet"
        label={t('training.diet')}
        help={t('training.dietHelp')}
        values={draft.dietTags}
        onChange={(dietTags) => onChange({ dietTags })}
        options={DIET_TAGS.map((d) => ({ value: d, label: t(`common:diet.${d}`) }))}
      />
    </View>
  );
}
