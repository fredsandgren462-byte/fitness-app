import Constants from 'expo-constants';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClock, useRepos } from '@/db/react';
import { dayKeyFor } from '@/domain/time/dayKey';
import { shareJsonFile } from '@/services/share';
import { useToastStore } from '@/state/toast';

/** "Export everything (JSON)": every record, in canonical units, through the share sheet. */
export function useExport(): { run: () => Promise<void>; busy: boolean } {
  const { t } = useTranslation('training');
  const repos = useRepos();
  const clock = useClock();
  const showToast = useToastStore((s) => s.show);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const data = repos.exportAll(Constants.expoConfig?.version ?? '0.0.0');
      const now = clock.now();
      const day = dayKeyFor(now, clock.offsetAt(now), 0);
      await shareJsonFile(
        `fitness-export-${day}.json`,
        JSON.stringify(data, null, 2),
        t('export.dialogTitle'),
      );
    } catch (e) {
      showToast(t('export.failed', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}
