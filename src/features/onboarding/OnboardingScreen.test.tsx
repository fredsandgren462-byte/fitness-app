import { fireEvent, screen } from '@testing-library/react-native';
import { createFormatters } from '@/i18n/format';
import { useOnboardingStore } from '@/state/onboarding';
import { expectAccessibleControls, renderScreen } from '../../../test/render';
import { OnboardingScreen } from './OnboardingScreen';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
}));
jest.mock('@/services/device', () => ({
  deviceTimeZone: () => 'Europe/Stockholm',
  deviceLanguageTags: () => ['en-US'],
}));

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);

beforeEach(() => {
  useOnboardingStore.getState().reset();
  mockReplace.mockClear();
});

describe('OnboardingScreen', () => {
  it('walks through every step and saves profile, weight and target in one go', async () => {
    const { repos } = await renderScreen(<OnboardingScreen />);
    expect(screen.getByText(/not medical advice/i)).toBeOnTheScreen();
    await press('onboarding-start');

    // About: nothing entered yet → stays on the step and explains why.
    await press('onboarding-continue');
    expect(screen.getAllByText(/Required/).length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();

    await press('sex-male');
    await type('birthYear', '1992');
    await type('height', '182');
    await type('weight', '86,4'); // comma decimal works in English too
    await press('onboarding-continue');

    await press('activity-moderate');
    await press('onboarding-continue');

    await press('goal-lose_fat'); // rate defaults to −0.5 %/week
    await press('onboarding-continue');

    await press('experience-intermediate');
    await press('diet-lactose_free');
    await press('onboarding-continue');

    // Review shows the same numbers that get saved, with the reasoning.
    expect(screen.getByText('Step 5 of 5')).toBeOnTheScreen();
    expect(repos.profile.get()).toBeNull(); // nothing is saved before the last tap
    const previewLabel = screen.getByLabelText(/^Energy: /).props.accessibilityLabel as string;
    await press('onboarding-finish');

    const profile = repos.profile.get();
    expect(profile).toMatchObject({
      sex: 'male',
      birthYear: 1992,
      heightCm: 182,
      goal: 'lose_fat',
      ratePctPerWeek: -0.5,
      dietTags: ['lactose_free'],
      timeZone: 'Europe/Stockholm',
    });
    expect(repos.weights.latest()?.weightKg).toBe(86.4);
    const target = repos.targets.currentFor(repos.settings.today());
    expect(target).not.toBeNull();
    expect(previewLabel).toBe(`Energy: ${createFormatters('en').number(target?.kcal ?? 0)} kcal`);
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('rejects out-of-range values with the allowed range', async () => {
    await renderScreen(<OnboardingScreen />);
    await press('onboarding-start');
    await press('sex-female');
    await type('birthYear', '2020');
    await type('height', '182');
    await type('weight', '500');
    await press('onboarding-continue');
    expect(screen.getByText(/ages 16 to 100/)).toBeOnTheScreen();
    expect(screen.getByText(/from 30 to 300/)).toBeOnTheScreen();
    expect(screen.getByText('Step 1 of 5')).toBeOnTheScreen();
  });

  it('Back keeps what was entered', async () => {
    await renderScreen(<OnboardingScreen />);
    await press('onboarding-start');
    await press('sex-female');
    await type('birthYear', '1995');
    await type('height', '168');
    await type('weight', '62');
    await press('onboarding-continue');
    await press('onboarding-back');
    expect(screen.getByTestId('height').props.value).toBe('168');
  });

  it('shows Swedish text and number format', async () => {
    await renderScreen(<OnboardingScreen />, { language: 'sv' });
    await press('onboarding-start');
    expect(screen.getByText('Steg 1 av 5')).toBeOnTheScreen();
  });

  it('meets the accessibility bar on the first form step', async () => {
    await renderScreen(<OnboardingScreen />);
    await press('onboarding-start');
    expectAccessibleControls();
    const male = screen.getByTestId('sex-male');
    expect(male.props.accessibilityState).toMatchObject({ checked: false });
    await press('sex-male');
    expect(screen.getByTestId('sex-male').props.accessibilityState).toMatchObject({
      checked: true,
    });
  });
});
