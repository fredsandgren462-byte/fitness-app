import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useDb } from '@/db/react';
import { useFormat } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { useCurrentTarget, useLatestWeight, useToday } from '../profile/hooks';
import { TargetSummary } from '../targets/TargetViews';
import { TodayWorkoutCard } from '../training/TrainScreen';

function InfoCard({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  const { spacing } = useTheme();
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name={icon} color="textMuted" />
        <AppText variant="label">{title}</AppText>
      </View>
      <AppText color="textMuted">{body}</AppText>
    </Card>
  );
}

export function TodayScreen() {
  const { t } = useTranslation(['today', 'targets', 'common']);
  const format = useFormat();
  const router = useRouter();
  const { colors, radii, spacing } = useTheme();
  const { name: dbName } = useDb();
  const today = useToday();
  const target = useCurrentTarget();
  const weight = useLatestWeight();

  return (
    <Screen>
      <View>
        <AppText variant="headline">{t('title')}</AppText>
        <AppText color="textMuted">{format.day(today)}</AppText>
      </View>

      {dbName === 'demo' ? (
        <View
          testID="demo-banner"
          accessibilityRole="alert"
          style={{
            flexDirection: 'row',
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radii.md,
            borderWidth: 1,
            borderColor: colors.warning,
          }}
        >
          <Icon name="flask-outline" color="warning" />
          <AppText style={{ flex: 1 }}>{t('demoBanner')}</AppText>
        </View>
      ) : null}

      {target ? (
        <View style={{ gap: spacing.sm }}>
          <TargetSummary target={target} title={t('targets')} />
          <Button
            testID="why-targets"
            variant="ghost"
            icon="help-circle-outline"
            label={t('targets:why')}
            onPress={() => router.push('/targets')}
          />
        </View>
      ) : null}

      <TodayWorkoutCard today={today} />
      <InfoCard icon="moon-outline" title={t('sleep.title')} body={t('sleep.empty')} />
      {weight ? (
        <InfoCard
          icon="scale-outline"
          title={t('latestWeight')}
          body={t('weightOn', {
            weight: t('common:units.kg', { value: format.decimal(weight.weightKg) }),
            date: format.day(weight.dayKey),
          })}
        />
      ) : null}
      <InfoCard icon="bulb-outline" title={t('tip.title')} body={t('tip.empty')} />
    </Screen>
  );
}
