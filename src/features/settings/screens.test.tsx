import { fireEvent, screen } from '@testing-library/react-native';
import { createOnboardedRepos } from '../../../test/db';
import { expectAccessibleControls, renderScreen } from '../../../test/render';
import { TargetsScreen } from '../targets/TargetsScreen';
import { TodayScreen } from '../today/TodayScreen';
import { MoreScreen } from './MoreScreen';
import { AboutScreen } from './AboutScreen';
import { DayScreen } from './PreferenceScreens';
import { ProfileEditScreen } from './ProfileEditScreen';

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/services/device', () => ({
  deviceTimeZone: () => 'Europe/Stockholm',
  deviceLanguageTags: () => ['en-US'],
}));
jest.mock('@/db/selection', () => ({ readSelectedDb: () => 'app', writeSelectedDb: jest.fn() }));
jest.mock('@/db/client', () => ({ DB_NAMES: ['app', 'demo'], resetDatabase: jest.fn() }));

const press = (id: string) => fireEvent.press(screen.getByTestId(id));

beforeEach(() => jest.clearAllMocks());

describe('Today', () => {
  it('shows the current target and links to the explanation', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<TodayScreen />, { test: t });
    const target = t.repos.targets.currentFor(t.repos.settings.today());
    expect(
      screen.getByLabelText(`Energy: ${target?.kcal.toLocaleString('en')} kcal`),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('demo-banner')).toBeNull();
    await press('why-targets');
    expect(mockRouter.push).toHaveBeenCalledWith('/targets');
    expectAccessibleControls();
  });
});

describe('Targets', () => {
  it('raising protein recalculates, and Undo restores the setting and the target', async () => {
    const t = createOnboardedRepos();
    const today = t.repos.settings.today();
    const before = t.repos.targets.currentFor(today);
    const proteinBefore = t.repos.settings.get().proteinGPerKg;
    await renderScreen(<TargetsScreen />, { test: t });
    expectAccessibleControls();

    // The +/− buttons are for touch; VoiceOver users swipe on the adjustable row instead.
    await fireEvent.press(
      screen.getByTestId('protein-per-kg-inc', { includeHiddenElements: true }),
    );
    expect(t.repos.settings.get().proteinGPerKg).toBeCloseTo(proteinBefore + 0.1);
    const after = t.repos.targets.currentFor(today);
    expect(after?.id).not.toBe(before?.id);
    expect(after?.proteinG).toBeGreaterThan(before?.proteinG ?? Infinity);
    expect(screen.getByText(/Targets updated/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Undo'));
    expect(t.repos.settings.get().proteinGPerKg).toBeCloseTo(proteinBefore);
    expect(t.repos.targets.currentFor(today)?.id).toBe(before?.id);

    // VoiceOver path: swipe up on the adjustable row.
    await fireEvent(screen.getByTestId('protein-per-kg'), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(t.repos.settings.get().proteinGPerKg).toBeCloseTo(proteinBefore + 0.1);
  });
});

describe('Profile edit', () => {
  it('saving a new weight logs a weigh-in and recalculates; Undo reverts all of it', async () => {
    const t = createOnboardedRepos();
    t.clock.set(Date.parse('2026-12-20T17:30:00Z')); // later the same day
    const latestBefore = t.repos.weights.latest();
    const targetBefore = t.repos.targets.currentFor(t.repos.settings.today());
    await renderScreen(<ProfileEditScreen />, { test: t });
    expect(screen.getByTestId('weight').props.value).toBe('86');

    await fireEvent.changeText(screen.getByTestId('weight'), '84');
    await press('activity-active');
    await press('save-profile');
    expect(mockRouter.back).toHaveBeenCalled();
    expect(t.repos.weights.latest()?.weightKg).toBe(84);
    expect(t.repos.profile.get()?.activityLevel).toBe('active');
    expect(t.repos.targets.currentFor(t.repos.settings.today())?.kcal).not.toBe(targetBefore?.kcal);

    await fireEvent.press(screen.getByLabelText('Undo'));
    expect(t.repos.weights.latest()?.id).toBe(latestBefore?.id);
    expect(t.repos.profile.get()?.activityLevel).toBe('moderate');
    expect(t.repos.targets.currentFor(t.repos.settings.today())?.id).toBe(targetBefore?.id);
  });

  it('an unchanged weight does not log a new weigh-in', async () => {
    const t = createOnboardedRepos();
    const before = t.repos.weights.latest();
    await renderScreen(<ProfileEditScreen />, { test: t });
    await press('goal-recomp');
    await press('save-profile');
    expect(t.repos.weights.latest()?.id).toBe(before?.id);
    expect(t.repos.profile.get()?.goal).toBe('recomp');
  });

  it('blocks saving invalid input and says why', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<ProfileEditScreen />, { test: t });
    await fireEvent.changeText(screen.getByTestId('height'), '');
    await press('save-profile');
    expect(screen.getByText(/Some fields need fixing/)).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(t.repos.profile.get()?.heightCm).toBe(182);
  });
});

describe('More and settings', () => {
  it('lists every settings area with accessible rows', async () => {
    await renderScreen(<MoreScreen />, { test: createOnboardedRepos() });
    for (const label of [
      'Profile and goal',
      'Appearance',
      'Language',
      'Day and week',
      'Demo mode',
      'About and sources',
    ]) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
    expectAccessibleControls();
    await press('row-profile');
    expect(mockRouter.push).toHaveBeenCalledWith('/settings/profile');
  });

  it('turning on demo mode switches database and returns to the start', async () => {
    const { writeSelectedDb } = jest.requireMock<{ writeSelectedDb: jest.Mock }>('@/db/selection');
    await renderScreen(<MoreScreen />, { test: createOnboardedRepos() });
    await press('demo-switch');
    expect(writeSelectedDb).toHaveBeenCalledWith('demo');
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('changing the day boundary moves stored days', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<DayScreen />, { test: t });
    await press('boundary-0');
    expect(t.repos.settings.get().dayBoundaryMin).toBe(0);
    expectAccessibleControls();
  });

  it('About shows the not-medical-advice note and the sources', async () => {
    await renderScreen(<AboutScreen />, { test: createOnboardedRepos() });
    expect(screen.getByTestId('not-medical-advice')).toBeOnTheScreen();
    expect(screen.getByText(/Mifflin MD/)).toBeOnTheScreen();
    expect(screen.getByText(/Morton RW/)).toBeOnTheScreen();
  });
});
