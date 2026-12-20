import { AppProviders } from '@/features/app-shell/AppProviders';
import { RootStack } from '@/features/app-shell/navigation';

// Deep links (e.g. /targets) get the tabs underneath, so Back always has somewhere to go.
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  return (
    <AppProviders>
      <RootStack />
    </AppProviders>
  );
}
