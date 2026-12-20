import { useTranslation } from 'react-i18next';
import { Screen } from '@/ui/Screen';
import { EmptyState } from '@/ui/EmptyState';
import { AppText } from '@/ui/AppText';

/** Temporary tab content until the feature's phase lands; still teaches what the tab is for. */
export function ComingSoon({ tab }: { tab: 'train' | 'food' | 'body' }) {
  const { t } = useTranslation(['today', 'common']);
  const content = {
    train: { icon: 'barbell-outline', body: t('workout.empty') },
    food: { icon: 'restaurant-outline', body: t('foodSoon') },
    body: { icon: 'body-outline', body: t('bodySoon') },
  } as const;
  return (
    <Screen>
      <AppText variant="headline">{t(`common:tabs.${tab}`)}</AppText>
      <EmptyState
        icon={content[tab].icon}
        title={t(`common:tabs.${tab}`)}
        body={content[tab].body}
      />
    </Screen>
  );
}
