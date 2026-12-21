import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useClock, useRepos } from '@/db/react';
import { restEndsAtMs } from '@/domain/training/rest';
import { haptics } from '@/services/haptics';
import { cancelRestEnd, configureNotifications, scheduleRestEnd } from '@/services/notifications';
import { useActiveWorkout } from './hooks';

/** A rest that ended longer ago than this (app was in the background) ends without a buzz. */
const LATE_MS = 3000;

/**
 * Keeps the device in step with the rest timer stored on the active workout, wherever the user is
 * in the app: a local notification for when the phone is locked, and a haptic plus clearing the
 * timer when it runs out in the app. The timer itself lives in the database, so it survives a
 * force-quit; on the next launch this reschedules or clears it.
 */
export function RestTimerBridge() {
  const { t } = useTranslation('training');
  const repos = useRepos();
  const clock = useClock();
  const active = useActiveWorkout();
  const workoutId = active?.id ?? null;
  const endsAt = active?.rest ? restEndsAtMs(active.rest) : null;

  useEffect(() => configureNotifications(), []);

  useEffect(() => {
    if (endsAt === null) {
      void cancelRestEnd();
      return;
    }
    void scheduleRestEnd(endsAt, {
      title: t('rest.notificationTitle'),
      body: t('rest.notificationBody'),
    });
  }, [endsAt, t]);

  useEffect(() => {
    if (endsAt === null || workoutId === null) return;
    const end = () => {
      if (clock.now() - endsAt < LATE_MS) haptics.restDone();
      repos.workouts.clearRest(workoutId);
    };
    const id = setTimeout(end, Math.max(0, endsAt - clock.now()));
    return () => clearTimeout(id);
  }, [endsAt, workoutId, clock, repos]);

  return null;
}
