import { Redirect, Stack, Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon, type IconName } from '@/ui/Icon';
import { useProfile } from '../profile/hooks';

export function RootStack() {
  const { t } = useTranslation(['common', 'targets', 'settings']);
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
        headerBackTitle: t('common:actions.back'),
      }}
    >
      <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="targets" options={{ title: t('targets:title') }} />
      <Stack.Screen name="settings/profile" options={{ title: t('settings:profile.title') }} />
      <Stack.Screen
        name="settings/appearance"
        options={{ title: t('settings:appearance.title') }}
      />
      <Stack.Screen name="settings/language" options={{ title: t('settings:language.title') }} />
      <Stack.Screen name="settings/day" options={{ title: t('settings:day.title') }} />
      <Stack.Screen name="settings/about" options={{ title: t('settings:about.title') }} />
    </Stack>
  );
}

const TAB_ICONS: Record<string, IconName> = {
  index: 'today-outline',
  train: 'barbell-outline',
  food: 'restaurant-outline',
  body: 'body-outline',
  more: 'ellipsis-horizontal-circle-outline',
};

/** The tabs are the entry route ("/"); without a profile the user is sent to onboarding first. */
export function MainTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const profile = useProfile();
  if (!profile) return <Redirect href="/onboarding" />;
  const tab = (name: keyof typeof TAB_ICONS, title: string) => (
    <Tabs.Screen
      name={name}
      options={{
        title,
        tabBarAccessibilityLabel: title,
        tabBarIcon: ({ focused }) => (
          <Icon
            name={
              (TAB_ICONS[name] ?? 'ellipse').replace(
                '-outline',
                focused ? '' : '-outline',
              ) as IconName
            }
            color={focused ? 'primaryText' : 'textMuted'}
          />
        ),
      }}
    />
  );
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryText,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}
    >
      {tab('index', t('tabs.today'))}
      {tab('train', t('tabs.train'))}
      {tab('food', t('tabs.food'))}
      {tab('body', t('tabs.body'))}
      {tab('more', t('tabs.more'))}
    </Tabs>
  );
}
