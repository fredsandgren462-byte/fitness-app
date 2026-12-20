import * as Notifications from 'expo-notifications';

/** One fixed id: scheduling again replaces the previous rest alert, cancelling needs no stored id. */
const REST_ID = 'rest-timer';

/**
 * While the app is open the in-app countdown and haptics handle the end of rest, so alerts are
 * not shown in the foreground; they only appear when the phone is locked or the app is closed.
 */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
  });
}

/** Asks once; returns whether alerts are allowed. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function notificationsAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

export async function scheduleRestEnd(
  atMs: number,
  content: { title: string; body: string },
): Promise<void> {
  await cancelRestEnd();
  if (atMs <= Date.now()) return;
  await Notifications.scheduleNotificationAsync({
    identifier: REST_ID,
    content: { ...content, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: atMs },
  });
}

export async function cancelRestEnd(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_ID);
  } catch {
    // Nothing scheduled.
  }
}
