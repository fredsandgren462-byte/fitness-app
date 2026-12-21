/**
 * Boots the real router (src/app) and app shell on in-memory SQLite: the same routes, providers,
 * migrations and screens as on the phone, minus the native modules.
 */
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import path from 'node:path';
import { createTestDatabase, EXAMPLE_PROFILE } from '../../../test/db';

type Handle = ReturnType<typeof createTestDatabase>;
const mockDbs = new Map<string, Handle>();
const mockSelection = { current: 'app' };

jest.mock('@/db/client', () => ({
  DB_NAMES: ['app', 'demo'],
  openAppDatabase: (name: string) => {
    if (!mockDbs.has(name))
      mockDbs.set(name, jest.requireActual('../../../test/db').createTestDatabase());
    return { name, db: mockDbs.get(name)?.db };
  },
  resetDatabase: (name: string) => mockDbs.delete(name),
}));
// Migrations already ran in createTestDatabase (same SQL files the phone bundles).
jest.mock('drizzle-orm/expo-sqlite/migrator', () => ({ migrate: () => Promise.resolve() }));
jest.mock('@/db/selection', () => ({
  readSelectedDb: () => mockSelection.current,
  writeSelectedDb: (name: string) => {
    mockSelection.current = name;
  },
}));
jest.mock('@/services/device', () => ({
  deviceTimeZone: () => 'Europe/Stockholm',
  deviceLanguageTags: () => ['en-US'],
}));
jest.mock('@/services/ids', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const APP_DIR = path.join(__dirname, '..', '..', 'app');

beforeEach(() => {
  mockDbs.clear();
  mockSelection.current = 'app';
  jest.requireActual<typeof import('@/state/app')>('@/state/app').useAppStore.setState({
    dbName: 'app',
    dbGeneration: 0,
  });
});

/** An onboarded user in the app database, as if they had finished onboarding earlier. */
function onboard() {
  const { createRepos } =
    jest.requireActual<typeof import('@/db/repositories')>('@/db/repositories');
  const { createChangeBus } = jest.requireActual<typeof import('@/db/bus')>('@/db/bus');
  const handle = createTestDatabase();
  mockDbs.set('app', handle);
  const repos = createRepos({
    db: handle.db,
    clock: { now: () => Date.now(), offsetAt: () => 60 },
    newId: () => 'seed-' + Math.random().toString(36).slice(2),
    bus: createChangeBus(),
  });
  repos.actions.completeOnboarding({
    profile: { ...EXAMPLE_PROFILE, dietTags: [] },
    weightKg: 86,
    timeZone: 'Europe/Stockholm',
  });
}

describe('app shell', () => {
  it('sends a new user to onboarding', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/' });
    expect(await screen.findByTestId('onboarding-start')).toBeOnTheScreen();
    expect(screen).toHavePathname('/onboarding');
  });

  it('opens Today for an onboarded user, and every tab renders', async () => {
    onboard();
    await renderRouter(APP_DIR, { initialUrl: '/' });
    expect(await screen.findByTestId('target-summary')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');

    for (const [tab, text] of [
      ['Train', /Start empty workout/],
      ['Food', /Food logging/],
      ['Body', /Body weight and sleep/],
    ] as const) {
      await fireEvent.press(screen.getByLabelText(tab));
      expect(await screen.findByText(text)).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByLabelText('More'));
    expect(await screen.findByText('Profile and goal')).toBeOnTheScreen();
  });

  it('logs a workout through the real routes: Train, workout, picker, history', async () => {
    onboard();
    await renderRouter(APP_DIR, { initialUrl: '/train' });
    await fireEvent.press(await screen.findByTestId('start-empty'));
    expect(await screen.findByTestId('workout-add')).toBeOnTheScreen();
    expect(screen).toHavePathname('/workout');

    await fireEvent.press(screen.getByTestId('workout-add'));
    await fireEvent.changeText(await screen.findByTestId('picker-search'), 'bench barbell');
    expect(screen).toHavePathname('/exercises/pick');
    await fireEvent.press(screen.getByText('Bench press (barbell)'));

    expect(await screen.findByText('Bench press (barbell)')).toBeOnTheScreen();
    expect(screen).toHavePathname('/workout');
    const reps = screen.getByLabelText('Reps');
    await fireEvent.press(screen.getByLabelText('Increase Weight'));
    await fireEvent.changeText(reps, '5');
    await fireEvent.press(screen.getByLabelText('Log set 1: 20 kg × 5'));
    expect(await screen.findByLabelText('Set 1: 20 kg × 5. Edit')).toBeOnTheScreen();
    expect(screen.getByTestId('rest-bar')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('workout-finish'));
    expect(await screen.findByText('Workout saved')).toBeOnTheScreen();
    await fireEvent.press(await screen.findByTestId('row-history'));
    expect(await screen.findByText(/1 exercise · 1 set/)).toBeOnTheScreen();
    expect(screen).toHavePathname('/history');
  });

  it('demo mode seeds 90 days in a separate database and shows a banner', async () => {
    await renderRouter(APP_DIR, { initialUrl: '/' });
    await screen.findByTestId('onboarding-start');

    // Switch databases the way the More screen's demo toggle does.
    const { useAppStore } = jest.requireActual<typeof import('@/state/app')>('@/state/app');
    mockSelection.current = 'demo';
    await act(async () => useAppStore.getState().setDbName('demo'));

    expect(await screen.findByTestId('demo-banner', {}, { timeout: 5000 })).toBeOnTheScreen();
    const demo = mockDbs.get('demo');
    const app = mockDbs.get('app');
    expect(
      (demo?.sqlite.prepare('select count(*) as n from weight_entry').get() as { n: number }).n,
    ).toBeGreaterThan(60);
    expect(app?.sqlite.prepare('select count(*) as n from profile').get()).toEqual({ n: 0 });
  });
});
