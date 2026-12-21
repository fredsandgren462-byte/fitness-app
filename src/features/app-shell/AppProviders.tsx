import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DatabaseProvider, readSelectedDb, type DatabaseProviderProps } from '@/db/react';
import { seedDemoData } from '@/db/seed/demo';
import { I18nProvider, pickLanguage } from '@/i18n';
import { resources } from '@/i18n/resources';
import { deviceClock } from '@/services/clock';
import { deviceLanguageTags, deviceTimeZone } from '@/services/device';
import { newId } from '@/services/ids';
import { useAppStore } from '@/state/app';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Screen } from '@/ui/Screen';
import { ToastHost } from '@/ui/Toast';
import { useSettings } from '../profile/hooks';
import { RestTimerBridge } from '../training/RestTimerBridge';

/** Seeds demo.db the first time demo mode is opened (stable reference for the provider effect). */
const seedIfDemo: NonNullable<DatabaseProviderProps['onReady']> = ({ name, db, repos }) => {
  if (name === 'demo' && !repos.profile.get()) {
    // The demo database starts on the phone's language.
    const names = resources[pickLanguage(null, deviceLanguageTags())].training.routines;
    seedDemoData(db, {
      nowMs: deviceClock.now(),
      offsetAt: deviceClock.offsetAt,
      timeZone: deviceTimeZone(),
      routineNames: { upper: names.demoUpper, lower: names.demoLower },
    });
  }
};

function Splash() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <AppText color="textMuted">{t('status.loading')}</AppText>
    </View>
  );
}

function DbError({ error }: { error: Error }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title">{t('status.dbError')}</AppText>
      <AppText color="textMuted">{t('status.dbErrorDetail', { message: error.message })}</AppText>
    </Screen>
  );
}

/** Theme + language from the user's settings (inside the database provider). */
function SettingsBridge({ deviceTags, children }: { deviceTags: string[]; children: ReactNode }) {
  const settings = useSettings();
  return (
    <ThemeProvider preference={settings.theme}>
      <I18nProvider preferred={settings.locale} deviceTags={deviceTags}>
        <SystemChrome />
        <RestTimerBridge />
        {children}
        <ToastHost />
      </I18nProvider>
    </ThemeProvider>
  );
}

function SystemChrome() {
  const { scheme, colors } = useTheme();
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg);
  }, [colors.bg]);
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [deviceTags] = useState(deviceLanguageTags);
  useState(() => useAppStore.getState().setDbName(readSelectedDb()));
  const dbName = useAppStore((s) => s.dbName);
  const generation = useAppStore((s) => s.dbGeneration);

  return (
    <SafeAreaProvider>
      {/* Outer theme/language: used only by the loading and error screens. */}
      <ThemeProvider preference="system">
        <I18nProvider preferred={null} deviceTags={deviceTags}>
          <DatabaseProvider
            key={`${dbName}-${generation}`}
            name={dbName}
            clock={deviceClock}
            newId={newId}
            onReady={seedIfDemo}
            loading={<Splash />}
            renderError={(e) => <DbError error={e} />}
          >
            <SettingsBridge deviceTags={deviceTags}>{children}</SettingsBridge>
          </DatabaseProvider>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
