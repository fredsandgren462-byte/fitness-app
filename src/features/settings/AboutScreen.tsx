import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { SOURCES } from './sources';

export function AboutScreen() {
  const { t } = useTranslation(['settings', 'common']);
  const { spacing } = useTheme();
  return (
    <Screen edges={['left', 'right']}>
      <Card testID="not-medical-advice">
        <AppText variant="label">{t('about.medical')}</AppText>
        <AppText>{t('common:notMedicalAdvice')}</AppText>
      </Card>
      <Card>
        <AppText variant="label">{t('about.privacy')}</AppText>
        <AppText>{t('about.privacyBody')}</AppText>
      </Card>
      <Card>
        <AppText variant="label">{t('about.sources')}</AppText>
        <AppText color="textMuted">{t('about.sourcesIntro')}</AppText>
        <View style={{ gap: spacing.md }}>
          {SOURCES.map((s) => (
            <View key={s.id} style={{ gap: spacing.xxs }}>
              <AppText variant="bodyStrong">{s.usedFor}</AppText>
              <AppText variant="caption" color="textMuted">
                {s.citation}
              </AppText>
            </View>
          ))}
        </View>
      </Card>
    </Screen>
  );
}
