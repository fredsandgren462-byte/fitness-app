/**
 * Device adapters are replaced for every test: they talk to native modules that do not exist in
 * Jest. Tests assert on these mocks (e.g. that a rest alert was scheduled or cancelled).
 */
jest.mock('@/services/notifications', () => ({
  configureNotifications: jest.fn(),
  ensureNotificationPermission: jest.fn(() => Promise.resolve(true)),
  notificationsAllowed: jest.fn(() => Promise.resolve(true)),
  scheduleRestEnd: jest.fn(() => Promise.resolve()),
  cancelRestEnd: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/services/haptics', () => ({
  haptics: { setLogged: jest.fn(), restDone: jest.fn(), record: jest.fn(), selection: jest.fn() },
}));
jest.mock('@/services/share', () => ({
  shareJsonFile: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-keep-awake', () => ({
  useKeepAwake: jest.fn(),
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));

export {};
