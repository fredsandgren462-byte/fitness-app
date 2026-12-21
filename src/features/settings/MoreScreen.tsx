import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { resetDatabase, useDb, writeSelectedDb, type DbName } from '@/db/react';
import { DEMO_DAYS } from '@/db/seed/demo';
import { LANGUAGE_NAMES, useFormat, useLanguage } from '@/i18n';
import { useAppStore } from '@/state/app';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { ListRow, Section, SwitchRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { useCurrentTarget, useSettings } from '../profile/hooks';
import { formatBoundary } from './format';
import { useExport } from './useExport';

export function MoreScreen() {
  const { t } = useTranslation(['settings', 'common', 'targets', 'training']);
  const exporter = useExport();
  const router = useRouter();
  const format = useFormat();
  const language = useLanguage();
  const settings = useSettings();
  const target = useCurrentTarget();
  const { name: dbName } = useDb();
  const setDbName = useAppStore((s) => s.setDbName);
  const bump = useAppStore((s) => s.bumpDbGeneration);

  const switchDb = (name: DbName) => {
    writeSelectedDb(name);
    setDbName(name);
    router.replace('/');
  };

  return (
    <Screen>
      <AppText variant="headline">{t('title')}</AppText>

      <Section title={t('sections.you')}>
        <ListRow
          testID="row-profile"
          icon="person-outline"
          label={t('profile.title')}
          onPress={() => router.push('/settings/profile')}
        />
        <ListRow
          testID="row-targets"
          icon="flag-outline"
          label={t('targets:title')}
          value={target ? t('common:units.kcal', { value: format.number(target.kcal) }) : undefined}
          onPress={() => router.push('/targets')}
        />
      </Section>

      <Section title={t('sections.app')}>
        <ListRow
          icon="contrast-outline"
          label={t('appearance.title')}
          value={t(`appearance.${settings.theme}`)}
          onPress={() => router.push('/settings/appearance')}
        />
        <ListRow
          icon="language-outline"
          label={t('language.title')}
          value={LANGUAGE_NAMES[language]}
          onPress={() => router.push('/settings/language')}
        />
        <ListRow
          testID="row-training"
          icon="barbell-outline"
          label={t('training:settings.title')}
          onPress={() => router.push('/settings/training')}
        />
        <ListRow
          icon="time-outline"
          label={t('day.title')}
          value={formatBoundary(settings.dayBoundaryMin)}
          onPress={() => router.push('/settings/day')}
        />
      </Section>

      <Section title={t('sections.data')}>
        <ListRow
          testID="row-export"
          icon="share-outline"
          label={t('training:export.row')}
          value={exporter.busy ? t('common:status.loading') : undefined}
          onPress={() => void exporter.run()}
        />
        <SwitchRow
          testID="demo-switch"
          label={t('demo.title')}
          description={t('demo.description', { count: DEMO_DAYS })}
          value={dbName === 'demo'}
          onChange={(on) => switchDb(on ? 'demo' : 'app')}
        />
      </Section>
      {dbName === 'demo' ? (
        <Button
          variant="secondary"
          icon="refresh-outline"
          label={t('demo.regenerate')}
          onPress={() => {
            resetDatabase('demo');
            bump();
          }}
        />
      ) : null}

      <Section title={t('sections.about')}>
        <ListRow
          icon="information-circle-outline"
          label={t('about.title')}
          onPress={() => router.push('/settings/about')}
        />
      </Section>
      <AppText variant="caption" color="textMuted" align="center">
        {t('about.version', { version: Constants.expoConfig?.version ?? '–' })}
      </AppText>
    </Screen>
  );
}
