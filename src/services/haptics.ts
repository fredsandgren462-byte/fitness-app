import * as Haptics from 'expo-haptics';

/** Fire-and-forget feedback; failures (e.g. haptics off) are ignored. */
export const haptics = {
  setLogged: () =>
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined),
  restDone: () =>
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined),
  selection: () => void Haptics.selectionAsync().catch(() => undefined),
};
