import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';
import { seededExerciseId } from '@/db/seed/exerciseCatalog';
import type { SetInput } from '@/db/react';
import { epley } from '@/domain/training/e1rm';
import { haptics } from '@/services/haptics';
import { useCelebrations } from '@/state/celebrations';
import { useToastStore } from '@/state/toast';
import { useWorkoutDrafts } from '@/state/workoutDrafts';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { Badge } from '@/ui/Badge';
import { createOnboardedRepos } from '../../../test/db';
import { expectAccessibleControls, renderScreen } from '../../../test/render';
import { HistoryScreen, SessionScreen } from '../training/HistoryScreen';
import { TrainingSettingsScreen } from '../training/TrainingSettingsScreen';
import { TrainScreen } from '../training/TrainScreen';
import { WorkoutScreen } from '../training/WorkoutScreen';
import { ExerciseProgressScreen } from './ExerciseProgressScreen';
import { VolumeScreen } from './VolumeScreen';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismiss: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  Stack: { Screen: () => null },
}));

const BENCH = seededExerciseId('barbell_bench_press');
const SQUAT = seededExerciseId('back_squat');
const DAY = 24 * 3600 * 1000;
type T = ReturnType<typeof createOnboardedRepos>;

/** A finished workout `daysAgo` days before the test clock's "now" (Sun 20 Dec 2026, 12:00). */
function past(t: T, daysAgo: number, exerciseId: string, sets: SetInput[]) {
  const now = t.clock.now();
  t.clock.set(now - daysAgo * DAY);
  const w = t.repos.workouts.start();
  const item = t.repos.workouts.addExercise(w.id, exerciseId);
  for (const s of sets) t.repos.workouts.logSet(item.id, s);
  t.repos.workouts.finish(w.id);
  t.clock.set(now);
  return w;
}
const kgReps = (loadKg: number, reps: number, n = 1): SetInput[] =>
  Array.from({ length: n }, () => ({ loadKg, reps }));

beforeEach(() => {
  jest.clearAllMocks();
  useWorkoutDrafts.getState().reset();
  useToastStore.getState().dismiss();
  useCelebrations.setState({ setId: null });
});

describe('suggestions while logging', () => {
  it('suggests more weight with its rule and numbers, and pre-fills it for a one-tap log', async () => {
    const t = createOnboardedRepos();
    past(t, 3, BENCH, kgReps(80, 12, 3));
    const w = t.repos.workouts.start();
    const item = t.repos.workouts.addExercise(w.id, BENCH);
    await renderScreen(<WorkoutScreen />, { test: t });

    expect(screen.getByText('Next: 82.5 kg × 8')).toBeTruthy();
    expect(
      screen.getByText(
        /every set at 80 kg reached the top of 8–12 reps \(12, 12, 12\)\. Rule: then add 2\.5 kg and start again at 8 reps\./,
      ),
    ).toBeTruthy();
    // No rep range in a freestyle workout: says which default it used.
    expect(screen.getByText(/No rep range set, so 8–12 is used/)).toBeTruthy();
    expect(screen.getByLabelText('Log set 1: 82.5 kg × 8')).toBeTruthy();

    // Logging it is one tap, and it is a record: celebrated with haptics, a toast and a badge.
    await fireEvent.press(screen.getByTestId(`log-${item.id}`));
    expect(haptics.record).toHaveBeenCalledTimes(1);
    expect(haptics.setLogged).not.toHaveBeenCalled();
    expect(screen.getByText('New record! Heaviest weight: 82.5 kg (was 80 kg)')).toBeTruthy();
    const setId = t.repos.workouts.detail(w.id)?.exercises[0]?.sets[0]?.id ?? '';
    expect(screen.getByTestId(`record-${setId}`)).toBeTruthy();
    expect(screen.getByLabelText(/Set 1: 82.5 kg × 8, New record\. Edit/)).toBeTruthy();
    await screen.unmount();
  });

  it('explains why to hold the weight', async () => {
    const t = createOnboardedRepos();
    past(t, 3, BENCH, [...kgReps(80, 12, 2), { loadKg: 80, reps: 9 }]);
    t.repos.workouts.start();
    const w = t.repos.workouts.active();
    t.repos.workouts.addExercise(w?.id ?? '', BENCH);
    await renderScreen(<WorkoutScreen />, { test: t });
    expect(screen.getByText('Next: stay at 80 kg')).toBeTruthy();
    expect(
      screen.getByText(/Last time: 12, 12, 9 reps\. Rule: add weight once every set/),
    ).toBeTruthy();
    expect(haptics.record).not.toHaveBeenCalled();
    await screen.unmount();
  });

  it('flags a stall on the card with the deload weight', async () => {
    const t = createOnboardedRepos();
    past(t, 35, SQUAT, kgReps(115, 6));
    past(t, 28, SQUAT, kgReps(120, 6));
    past(t, 21, SQUAT, kgReps(120, 5));
    past(t, 14, SQUAT, kgReps(120, 5));
    past(t, 7, SQUAT, kgReps(120, 5));
    const w = t.repos.workouts.start();
    const item = t.repos.workouts.addExercise(w.id, SQUAT);
    await renderScreen(<WorkoutScreen />, { test: t });
    const stall = screen.getByTestId(`advice-${item.id}-stall`);
    expect(stall.props.accessibilityLabel).toMatch(
      /^Progress has stalled\. No better estimated 1RM in 3 sessions over 21 days \(best: 144 kg on .+\)\. Rule: flagged after at least 3 sessions and 3 weeks without a new best\. Try a deload: one week at 105 kg/,
    );
    await screen.unmount();
  });
});

describe('record celebration motion', () => {
  // React Native's Jest setup mocks this as a function resolving to false: put that back.
  afterEach(() => jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false));
  async function logRecord(reduceMotion: boolean) {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
    const spring = jest.spyOn(Animated, 'spring');
    const t = createOnboardedRepos();
    past(t, 3, BENCH, kgReps(80, 8));
    const w = t.repos.workouts.start();
    const item = t.repos.workouts.addExercise(w.id, BENCH);
    await renderScreen(<WorkoutScreen />, { test: t });
    await fireEvent.press(screen.getByTestId(`next-${item.id}-load-inc`));
    await fireEvent.press(screen.getByTestId(`log-${item.id}`));
    const setId = t.repos.workouts.detail(w.id)?.exercises[0]?.sets[0]?.id ?? '';
    return { spring, setId };
  }

  it('pops the record badge in', async () => {
    const { spring, setId } = await logRecord(false);
    expect(haptics.record).toHaveBeenCalled();
    expect(useCelebrations.getState().setId).toBe(setId);
    expect(spring).toHaveBeenCalled();
    await screen.unmount();
    spring.mockRestore();
  });

  it('with Reduce Motion on, shows the badge without animating it', async () => {
    const { spring, setId } = await logRecord(true);
    expect(haptics.record).toHaveBeenCalled();
    expect(useCelebrations.getState().setId).toBeNull();
    expect(spring).not.toHaveBeenCalled();
    expect(screen.getByTestId(`record-${setId}`)).toBeTruthy();
    await screen.unmount();
    spring.mockRestore();
  });

  it('a badge never animates without celebrate', async () => {
    const spring = jest.spyOn(Animated, 'spring');
    await render(
      <ThemeProvider preference="dark">
        <Badge icon="trophy-outline" label="Record" />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText('Record')).toBeTruthy();
    expect(spring).not.toHaveBeenCalled();
    await screen.unmount();
    spring.mockRestore();
  });
});

describe('exercise progress', () => {
  function stalledSquat() {
    const t = createOnboardedRepos();
    past(t, 35, SQUAT, kgReps(115, 6));
    past(t, 28, SQUAT, [{ setType: 'warmup', loadKg: 140, reps: 1 }, ...kgReps(120, 6)]);
    past(t, 21, SQUAT, kgReps(120, 5));
    past(t, 14, SQUAT, kgReps(120, 5));
    past(t, 7, SQUAT, kgReps(120, 5));
    return t;
  }

  it('charts estimated 1RM with a spoken summary and a data table', async () => {
    const t = stalledSquat();
    await renderScreen(<ExerciseProgressScreen exerciseId={SQUAT} />, { test: t });
    const chart = screen.getByLabelText(/^Est\. 1RM over 5 sessions: /);
    expect(chart.props.accessibilityLabel).toMatch(/138 kg on .+, 140 kg on .+\. Best 144 kg\.$/);

    expect(screen.queryByTestId('chart-table')).toBeNull();
    await fireEvent.press(screen.getByText('Show data'));
    expect(screen.getByTestId('chart-table')).toBeTruthy();
    expect(screen.getAllByLabelText(/: 140 kg$/)).toHaveLength(3);
    expect(screen.getAllByLabelText(/: 144 kg$/)).toHaveLength(1);
    await fireEvent.press(screen.getByText('Hide data'));
    expect(screen.queryByTestId('chart-table')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Chart: Top weight'));
    expect(
      screen.getByLabelText(
        /^Top weight over 5 sessions: 115 kg on .+, 120 kg on .+\. Best 120 kg\.$/,
      ),
    ).toBeTruthy();
    expectAccessibleControls();
    await screen.unmount();
  });

  it('shows bests with both formulas labelled, records with their rule, and the stall', async () => {
    const t = stalledSquat();
    await renderScreen(<ExerciseProgressScreen exerciseId={SQUAT} />, { test: t });
    // The 140 kg warm-up single never counts.
    expect(screen.getByText('Estimated 1RM: 144 kg (Epley) · 139.4 kg (Brzycki)')).toBeTruthy();
    expect(screen.getByText('Heaviest: 120 kg × 6')).toBeTruthy();
    expect(screen.getByText(/Heaviest weight: 120 kg \(was 115 kg\)/)).toBeTruthy();
    expect(screen.getByText(/Best estimated 1RM: 144 kg \(was 138 kg\)/)).toBeTruthy();
    expect(
      screen.getByText(/Warm-ups never count, and your first session only sets the baseline/),
    ).toBeTruthy();
    expect(screen.getByText('Progress has stalled')).toBeTruthy();
    expect(screen.getByText(/Try a deload: one week at 105 kg/)).toBeTruthy();
    expect(screen.queryByTestId('exercise-edit')).toBeNull(); // built-in
    expect(epley(120, 6)).toBe(144);
    await screen.unmount();
  });

  it('teaches what to do when there is no history, and lets you edit your own exercise', async () => {
    const t = createOnboardedRepos();
    const ex = t.repos.exercises.createCustom({
      name: 'Landmine press',
      equipment: 'barbell',
      pattern: 'push_v',
      loadType: 'external',
      region: 'upper',
      primary: ['front_delts'],
      secondary: [],
    });
    await renderScreen(<ExerciseProgressScreen exerciseId={ex.id} />, { test: t });
    expect(screen.getByText('No sets logged yet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('exercise-edit'));
    expect(mockRouter.push).toHaveBeenCalledWith(`/exercises/${ex.id}/edit`);
    expect(screen.getByText('Main muscles: Front delts')).toBeTruthy();
    await screen.unmount();
  });

  it('charts the top weight when no set qualifies for an e1RM (over 10 reps)', async () => {
    const t = createOnboardedRepos();
    const RAISE = seededExerciseId('lateral_raise');
    past(t, 5, RAISE, kgReps(10, 15, 3));
    past(t, 2, RAISE, kgReps(10, 16, 3));
    await renderScreen(<ExerciseProgressScreen exerciseId={RAISE} />, { test: t });
    expect(screen.queryByLabelText('Chart: Est. 1RM')).toBeNull();
    expect(screen.getByLabelText(/^Top weight over 2 sessions: /)).toBeTruthy();
    expect(screen.getByText('Heaviest: 10 kg × 16')).toBeTruthy();
    await screen.unmount();
  });

  it('reads one session without a trend', async () => {
    const t = createOnboardedRepos();
    past(t, 2, BENCH, kgReps(80, 8));
    await renderScreen(<ExerciseProgressScreen exerciseId={BENCH} />, { test: t });
    expect(screen.getByLabelText(/^Est\. 1RM: one session so far, 101\.3 kg on /)).toBeTruthy();
    expect(screen.getByText(/No records yet/)).toBeTruthy();
    await screen.unmount();
  });
});

describe('weekly volume', () => {
  it('lists hard sets per muscle with status in words, and steps through weeks', async () => {
    const t = createOnboardedRepos();
    past(t, 9, SQUAT, kgReps(100, 5, 4)); // the week before
    // This week: 3 hard bench sets + 1 easy one (RIR 5) + a warm-up.
    past(t, 1, BENCH, [
      { setType: 'warmup', loadKg: 40, reps: 10 },
      ...kgReps(80, 8, 3),
      { loadKg: 60, reps: 10, rir: 5 },
    ]);
    await renderScreen(<VolumeScreen />, { test: t });
    expect(screen.getByTestId('week-label')).toHaveTextContent('This week');
    expect(screen.getByLabelText('Chest: 3 hard sets, Below 10')).toBeTruthy();
    expect(screen.getByLabelText('Triceps: 1.5 hard sets, Below 10')).toBeTruthy();
    expect(screen.getByText('Target range: 10–20 hard sets a week')).toBeTruthy();
    expect(screen.getByTestId('week-next').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expectAccessibleControls();

    await fireEvent.press(screen.getByTestId('week-prev'));
    expect(screen.getByTestId('week-label')).toHaveTextContent(/^Week of /);
    expect(screen.getByLabelText('Quads: 4 hard sets, Below 10')).toBeTruthy();
    expect(screen.getByLabelText('Glutes: 4 hard sets, Below 10')).toBeTruthy();
    expect(screen.queryByLabelText(/^Chest/)).toBeNull();
    expect(screen.getByTestId('week-prev').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('week-prev')); // disabled: stays
    await fireEvent.press(screen.getByTestId('week-next'));
    expect(screen.getByTestId('week-label')).toHaveTextContent('This week');
    await screen.unmount();
  });

  it('teaches with an empty state, and summarises the week on the Train tab', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<VolumeScreen />, { test: t });
    expect(screen.getByText('No hard sets this week')).toBeTruthy();
    await screen.unmount();

    past(t, 1, BENCH, kgReps(80, 8, 12));
    await renderScreen(<TrainScreen />, { test: t });
    // Chest 12 (in range), front delts and triceps 6 (below).
    expect(screen.getByText('1 in range · 2 below · 0 above')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('row-volume'));
    expect(mockRouter.push).toHaveBeenCalledWith('/volume');
    await screen.unmount();
  });
});

describe('records in history', () => {
  it('counts records per workout and lists them in the session', async () => {
    const t = createOnboardedRepos();
    past(t, 5, BENCH, kgReps(80, 8, 2));
    const w = past(t, 2, BENCH, kgReps(85, 8, 2));
    await renderScreen(<HistoryScreen />, { test: t });
    expect(screen.getByTestId(`history-${w.id}-records`)).toHaveTextContent(/3 records$/);
    expect(screen.getByLabelText(/, 3 records$/)).toBeTruthy();
    await screen.unmount();

    await renderScreen(<SessionScreen workoutId={w.id} />, { test: t });
    expect(
      screen.getByText(/Bench press \(barbell\): Heaviest weight: 85 kg \(was 80 kg\)/),
    ).toBeTruthy();
    expect(screen.getByText(/Most volume in one session: 1,360 kg \(was 1,280 kg\)/)).toBeTruthy();
    await screen.unmount();
  });
});

describe('training settings', () => {
  it('edits the weight steps the suggestion uses', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<TrainingSettingsScreen />, { test: t });
    expect(screen.getByText('Weight steps')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('step-upper-inc'));
    await fireEvent.press(screen.getByTestId('step-lower-dec'));
    expect(t.repos.settings.get()).toMatchObject({
      progressionUpperKg: 2.75,
      progressionLowerKg: 4.75,
    });
    await screen.unmount();
  });
});
