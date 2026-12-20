import { useTranslation } from 'react-i18next';
import { THEMES, useRepos } from '@/db/react';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, pickLanguage } from '@/i18n';
import { deviceLanguageTags } from '@/services/device';
import { AppText } from '@/ui/AppText';
import { ChoiceList } from '@/ui/ChoiceList';
import { Screen } from '@/ui/Screen';
import { useSettings } from '../profile/hooks';
import { formatBoundary } from './format';

export function AppearanceScreen() {
  const { t } = useTranslation('settings');
  const repos = useRepos();
  const settings = useSettings();
  return (
    <Screen edges={['left', 'right']}>
      <ChoiceList
        testID="theme"
        value={settings.theme}
        onChange={(theme) => repos.settings.update({ theme })}
        options={THEMES.map((th) => ({ value: th, label: t(`appearance.${th}`) }))}
      />
    </Screen>
  );
}

const DEVICE = 'device';

export function LanguageScreen() {
  const { t } = useTranslation('settings');
  const repos = useRepos();
  const settings = useSettings();
  const deviceLanguage = pickLanguage(null, deviceLanguageTags());
  return (
    <Screen edges={['left', 'right']}>
      <ChoiceList<string>
        testID="language"
        value={settings.locale ?? DEVICE}
        onChange={(v) => repos.settings.update({ locale: v === DEVICE ? null : v })}
        options={[
          {
            value: DEVICE,
            label: t('language.device', { language: LANGUAGE_NAMES[deviceLanguage] }),
          },
          ...SUPPORTED_LANGUAGES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] })),
        ]}
      />
      <AppText variant="caption" color="textMuted">
        {t('language.help')}
      </AppText>
    </Screen>
  );
}

const BOUNDARIES = [0, 60, 120, 180, 240, 300, 360];
const WEEK_STARTS = [1, 6, 7] as const;

export function DayScreen() {
  const { t } = useTranslation('settings');
  const repos = useRepos();
  const settings = useSettings();
  return (
    <Screen edges={['left', 'right']}>
      <ChoiceList
        testID="boundary"
        label={t('day.boundary')}
        help={t('day.boundaryHelp')}
        value={settings.dayBoundaryMin}
        onChange={(m) => repos.actions.changeDayBoundary(m)}
        options={BOUNDARIES.map((m) => ({ value: m, label: formatBoundary(m) }))}
      />
      <ChoiceList
        testID="week-start"
        label={t('day.weekStart')}
        value={settings.weekStartsOn}
        onChange={(d) => repos.settings.update({ weekStartsOn: d })}
        options={WEEK_STARTS.map((d) => ({ value: d, label: t(`day.weekdays.${d}`) }))}
      />
    </Screen>
  );
}
