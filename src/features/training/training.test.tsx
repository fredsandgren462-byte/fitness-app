import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { exportFileSchema } from '@/db/repositories/export';
import { seededExerciseId } from '@/db/seed/exerciseCatalog';
import {
  cancelRestEnd,
  ensureNotificationPermission,
  scheduleRestEnd,
} from '@/services/notifications';
import { shareJsonFile } from '@/services/share';
import { useToastStore } from '@/state/toast';
import { useWorkoutDrafts } from '@/state/workoutDrafts';
import { createOnboardedRepos } from '../../../test/db';
import { expectAccessibleControls, renderScreen } from '../../../test/render';
import { MoreScreen } from '../settings/MoreScreen';
import { ExerciseFormScreen } from './ExerciseFormScreen';
import { ExercisePickerScreen } from './ExercisePickerScreen';
import { HistoryScreen, SessionScreen } from './HistoryScreen';
import { RestTimerBridge } from './RestTimerBridge';
import { RoutineEditorScreen } from './RoutineEditorScreen';
import { TrainScreen } from './TrainScreen';
import { TrainingSettingsScreen } from './TrainingSettingsScreen';
import { WorkoutScreen } from './WorkoutScreen';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismiss: jest.fn(),
};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  Stack: { Screen: () => null },
}));
jest.mock('@/services/device', () => ({
  deviceTimeZone: () => 'Europe/Stockholm',
  deviceLanguageTags: () => ['en-US'],
}));
jest.mock('@/db/selection', () => ({ readSelectedDb: () => 'app', writeSelectedDb: jest.fn() }));
jest.mock('@/db/client', () => ({ DB_NAMES: ['app', 'demo'], resetDatabase: jest.fn() }));

const BENCH = seededExerciseId('barbell_bench_press');
const ROW = seededExerciseId('barbell_row');
const DAY_MS = 24 * 3600 * 1000;

type T = ReturnType<typeof createOnboardedRepos>;

/** A finished earlier workout with these sets, then the clock moves on two days. */
function previousWorkout(
  t: T,
  exerciseId: string,
  sets: [kg: number, reps: number][],
  routineId: string | null = null,
) {
  const w = t.repos.workouts.start({ routineId });
  const item = routineId
    ? t.repos.workouts.detail(w.id)?.exercises.find((e) => e.exerciseId === exerciseId)
    : t.repos.workouts.addExercise(w.id, exerciseId);
  if (!item) throw new Error('exercise not in workout');
  for (const [loadKg, reps] of sets) t.repos.workouts.logSet(item.id, { loadKg, reps });
  t.repos.workouts.finish(w.id);
  t.clock.set(t.clock.now() + 2 * DAY_MS);
  return w;
}

function startWith(t: T, exerciseIds: string[]) {
  const w = t.repos.workouts.start();
  const items = exerciseIds.map((id) => t.repos.workouts.addExercise(w.id, id));
  return { workout: w, items };
}

const setsOf = (t: T, itemId: string) =>
  t.repos.workouts
    .detail(t.repos.workouts.active()?.id ?? '')
    ?.exercises.find((e) => e.id === itemId)?.sets ?? [];

beforeEach(() => {
  jest.clearAllMocks();
  useWorkoutDrafts.getState().reset();
  useToastStore.getState().dismiss();
});

describe('live workout: logging a set', () => {
  it('logs the pre-filled set in 1 tap, and a changed set in 2', async () => {
    const t = createOnboardedRepos();
    previousWorkout(t, BENCH, [
      [80, 8],
      [80, 8],
      [80, 7],
    ]);
    const {
      items: [bench],
    } = startWith(t, [BENCH]);
    const id = bench?.id ?? '';
    await renderScreen(<WorkoutScreen />, { test: t });

    let presses = 0;
    const tap = async (testID: string) => {
      presses++;
      await fireEvent.press(screen.getByTestId(testID));
    };

    // Set 1 is pre-filled from last time: one tap on ✓.
    expect(screen.getByLabelText('Log set 1: 80 kg × 8')).toBeOnTheScreen();
    await tap(`log-${id}`);
    expect(presses).toBe(1);
    expect(setsOf(t, id).map((s) => [s.loadKg, s.reps])).toEqual([[80, 8]]);

    // Set 2 with 2.5 kg more: + then ✓.
    presses = 0;
    await tap(`next-${id}-load-inc`);
    await tap(`log-${id}`);
    expect(presses).toBe(2);
    expect(setsOf(t, id).map((s) => [s.loadKg, s.reps])).toEqual([
      [80, 8],
      [82.5, 8],
    ]);

    // The change carries forward: set 3 suggests 82.5 kg × 7 (last time's reps for set 3).
    expect(screen.getByLabelText('Log set 3: 82.5 kg × 7')).toBeOnTheScreen();
    expectAccessibleControls();
  });

  it('records set type and effort in the same tap as ✓, and repeats the last set in one tap', async () => {
    const t = createOnboardedRepos();
    const {
      items: [bench],
    } = startWith(t, [BENCH]);
    const id = bench?.id ?? '';
    await renderScreen(<WorkoutScreen />, { test: t });
    expect(screen.getByTestId(`last-${id}`)).toHaveTextContent(/No earlier sets/);

    // No history: the weight starts empty; ✓ explains what is missing instead of logging.
    await fireEvent.press(screen.getByTestId(`log-${id}`));
    expect(setsOf(t, id)).toHaveLength(0);
    expect(screen.getByText('Enter the weight and reps first.')).toBeOnTheScreen();

    // + from empty starts at the bar (20 kg); routine-less reps start empty, so type 5.
    await fireEvent.press(screen.getByTestId(`next-${id}-load-inc`));
    await fireEvent.changeText(screen.getByTestId(`next-${id}-reps`), '5');
    await fireEvent.press(screen.getByLabelText('Set type: Warm-up'));
    await fireEvent.press(screen.getByTestId(`log-${id}`));
    await fireEvent.press(screen.getByTestId(`next-${id}-load-inc`));
    await fireEvent.press(screen.getByLabelText('RIR: 2 reps in reserve'));
    await fireEvent.press(screen.getByTestId(`log-${id}`));
    await fireEvent.press(screen.getByTestId(`repeat-${id}`));

    expect(
      setsOf(t, id).map((s) => ({ type: s.setType, kg: s.loadKg, reps: s.reps, rir: s.rir })),
    ).toEqual([
      { type: 'warmup', kg: 20, reps: 5, rir: null },
      { type: 'working', kg: 22.5, reps: 5, rir: 2 },
      { type: 'working', kg: 22.5, reps: 5, rir: null },
    ]);
    expect(screen.getByLabelText('Set 1: 20 kg × 5, Warm-up. Edit')).toBeOnTheScreen();
    expect(screen.getByLabelText('Set 2: 22.5 kg × 5, RIR 2. Edit')).toBeOnTheScreen();
  });

  it('logs bodyweight, timed and cardio exercises with their own fields', async () => {
    const t = createOnboardedRepos();
    const {
      items: [pullUp, plank],
    } = startWith(t, [seededExerciseId('pull_up'), seededExerciseId('plank')]);
    await renderScreen(<WorkoutScreen />, { test: t });

    // Pull-up: added weight starts at 0 (body weight only); reps must be entered.
    await fireEvent.changeText(screen.getByTestId(`next-${pullUp?.id}-reps`), '8');
    await fireEvent.press(screen.getByTestId(`log-${pullUp?.id}`));
    await fireEvent.changeText(screen.getByTestId(`next-${plank?.id}-duration`), '60');
    await fireEvent.press(screen.getByTestId(`log-${plank?.id}`));

    const [pu] = setsOf(t, pullUp?.id ?? '');
    const [pl] = setsOf(t, plank?.id ?? '');
    expect([pu?.loadKg, pu?.reps]).toEqual([0, 8]);
    expect([pl?.durationS, pl?.loadKg, pl?.reps]).toEqual([60, null, null]);
    expect(screen.getByLabelText('Set 1: body weight × 8. Edit')).toBeOnTheScreen();
    expect(screen.getByLabelText('Set 1: 1:00. Edit')).toBeOnTheScreen();
  });
});

describe('previous-session numbers', () => {
  it('shows last time inline, from a freestyle workout inside a routine workout', async () => {
    const t = createOnboardedRepos();
    previousWorkout(t, BENCH, [
      [80, 8],
      [80, 8],
      [82.5, 6],
    ]);
    const routine = t.repos.routines.create('Push');
    t.repos.routines.addExercise(routine.id, BENCH);
    const w = t.repos.workouts.start({ routineId: routine.id });
    const item = t.repos.workouts.detail(w.id)?.exercises[0];
    await renderScreen(<WorkoutScreen />, { test: t });

    expect(screen.getByTestId(`last-${item?.id}`)).toHaveTextContent(
      'Last: 80 kg × 8, 8 · 82.5 kg × 6',
    );
    expect(screen.getByText('Push')).toBeOnTheScreen();
    expect(screen.getByText('0 of 3 sets')).toBeOnTheScreen();
  });

  it('shows last time from a routine workout inside a freestyle one, newest first', async () => {
    const t = createOnboardedRepos();
    const routine = t.repos.routines.create('Pull');
    t.repos.routines.addExercise(routine.id, ROW);
    previousWorkout(t, ROW, [[60, 10]]);
    previousWorkout(t, ROW, [[70, 10]], routine.id);
    const {
      items: [row],
    } = startWith(t, [ROW]);
    await renderScreen(<WorkoutScreen />, { test: t });
    expect(screen.getByTestId(`last-${row?.id}`)).toHaveTextContent('Last: 70 kg × 10');
    expect(screen.getByLabelText('Log set 1: 70 kg × 10')).toBeOnTheScreen();
  });
});

describe('rest timer', () => {
  it('schedules the alert when a set is logged, replaces it when the next set comes early, and cancels it on skip', async () => {
    const t = createOnboardedRepos();
    const {
      items: [bench],
    } = startWith(t, [BENCH]);
    const id = bench?.id ?? '';
    t.repos.workouts.logSet(id, { loadKg: 60, reps: 10 });
    const startedAt = t.clock.now();
    await renderScreen(
      <>
        <RestTimerBridge />
        <WorkoutScreen />
      </>,
      { test: t },
    );

    // Bench is a compound lift: the default 120 s.
    expect(scheduleRestEnd).toHaveBeenLastCalledWith(startedAt + 120_000, {
      title: 'Rest is over',
      body: 'Time for your next set.',
    });
    expect(screen.getByLabelText('Rest timer: 2:00 left')).toBeOnTheScreen();

    // Next set 40 s later: a new 2-minute rest replaces the pending alert.
    t.clock.set(startedAt + 40_000);
    await fireEvent.press(screen.getByTestId(`log-${id}`));
    expect(scheduleRestEnd).toHaveBeenLastCalledWith(startedAt + 160_000, expect.anything());

    await fireEvent.press(screen.getByTestId('rest-more'));
    expect(scheduleRestEnd).toHaveBeenLastCalledWith(startedAt + 175_000, expect.anything());

    jest.mocked(cancelRestEnd).mockClear();
    await fireEvent.press(screen.getByTestId('rest-skip'));
    expect(t.repos.workouts.active()?.rest).toBeNull();
    expect(cancelRestEnd).toHaveBeenCalled();
    expect(screen.queryByTestId('rest-bar')).toBeNull();
  });

  it('does not rest between the exercises of a superset', async () => {
    const t = createOnboardedRepos();
    const {
      items: [a, b],
    } = startWith(t, [BENCH, ROW]);
    t.repos.workouts.setSupersetWithPrevious(b?.id ?? '', true);
    t.repos.workouts.logSet(a?.id ?? '', { loadKg: 60, reps: 10 });
    await renderScreen(<RestTimerBridge />, { test: t });
    expect(scheduleRestEnd).not.toHaveBeenCalled();
    expect(cancelRestEnd).toHaveBeenCalled();

    await act(async () => {
      t.repos.workouts.logSet(b?.id ?? '', { loadKg: 50, reps: 10 });
    });
    expect(scheduleRestEnd).toHaveBeenCalledTimes(1);
  });

  it('survives a force-quit: the workout, its sets and the running timer come back', async () => {
    const t = createOnboardedRepos();
    const {
      items: [bench],
    } = startWith(t, [BENCH]);
    t.repos.workouts.logSet(bench?.id ?? '', { loadKg: 60, reps: 10 });
    const endsAt = t.clock.now() + 120_000;

    // The app is killed and opened again 30 s later: nothing in memory, only the database.
    useWorkoutDrafts.getState().reset();
    t.clock.set(t.clock.now() + 30_000);
    await renderScreen(
      <>
        <RestTimerBridge />
        <WorkoutScreen />
      </>,
      { test: t },
    );
    expect(screen.getByLabelText('Set 1: 60 kg × 10. Edit')).toBeOnTheScreen();
    expect(screen.getByLabelText('Rest timer: 1:30 left')).toBeOnTheScreen();
    expect(scheduleRestEnd).toHaveBeenLastCalledWith(endsAt, expect.anything());
    expect(screen.getByLabelText('Log set 2: 60 kg × 10')).toBeOnTheScreen();
  });
});

describe('workout lifecycle', () => {
  it('starts an empty workout from Train and asks for rest alerts then', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<TrainScreen />, { test: t });
    expect(screen.getByText('No routines yet')).toBeOnTheScreen();
    expectAccessibleControls();
    await fireEvent.press(screen.getByTestId('start-empty'));
    expect(t.repos.workouts.active()).not.toBeNull();
    expect(mockRouter.push).toHaveBeenCalledWith('/workout');
    expect(ensureNotificationPermission).toHaveBeenCalled();
    expect(screen.getByTestId('active-workout')).toHaveTextContent(/0 sets logged/);
  });

  it('finishes with Undo, and an empty workout is discarded instead of saved', async () => {
    const t = createOnboardedRepos();
    const {
      workout,
      items: [bench],
    } = startWith(t, [BENCH]);
    t.repos.workouts.logSet(bench?.id ?? '', { loadKg: 60, reps: 10 });
    await renderScreen(<WorkoutScreen />, { test: t });
    expectAccessibleControls();

    await fireEvent.press(screen.getByTestId('workout-finish'));
    expect(t.repos.workouts.active()).toBeNull();
    expect(t.repos.workouts.history().map((w) => w.id)).toEqual([workout.id]);
    expect(screen.getByText('Workout saved')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Undo'));
    expect(t.repos.workouts.active()?.id).toBe(workout.id);

    await act(async () => t.repos.workouts.removeSet(setsOf(t, bench?.id ?? '')[0]?.id ?? ''));
    await fireEvent.press(screen.getByTestId('workout-finish'));
    expect(screen.getByText('Empty workout discarded')).toBeOnTheScreen();
    expect(t.repos.workouts.history()).toEqual([]);
  });

  it('removes an exercise with Undo and toggles a superset from its options', async () => {
    const t = createOnboardedRepos();
    const {
      items: [a, b],
    } = startWith(t, [BENCH, ROW]);
    await renderScreen(<WorkoutScreen />, { test: t });

    await fireEvent.press(screen.getByTestId(`actions-${b?.id}`));
    await fireEvent.press(screen.getByTestId('exercise-superset'));
    const items = () => t.repos.workouts.detail(t.repos.workouts.active()?.id ?? '')?.exercises;
    expect(items()?.[1]?.supersetGroup).not.toBeNull();
    expect(items()?.[0]?.supersetGroup).toBe(items()?.[1]?.supersetGroup);
    expect(screen.getAllByLabelText('Superset A')).toHaveLength(2);

    await fireEvent.press(screen.getByTestId('exercise-remove'));
    expect(items()?.map((i) => i.id)).toEqual([a?.id]);
    await fireEvent.press(screen.getByLabelText('Undo'));
    expect(items()?.map((i) => i.id)).toEqual([a?.id, b?.id]);
  });

  it('shows the plates for the weight on the bar', async () => {
    const t = createOnboardedRepos();
    const {
      items: [bench],
    } = startWith(t, [BENCH]);
    t.repos.workouts.logSet(bench?.id ?? '', { loadKg: 102.5, reps: 5 });
    await renderScreen(<WorkoutScreen />, { test: t });
    await fireEvent.press(screen.getByTestId(`actions-${bench?.id}`));
    await fireEvent.press(screen.getByText('Plate calculator'));
    const result = within(screen.getByTestId('plates-result'));
    expect(result.getByText('1 × 25 kg')).toBeOnTheScreen();
    expect(result.getByText('1 × 15 kg')).toBeOnTheScreen();
    expect(result.getByText('1 × 1.25 kg')).toBeOnTheScreen();
  });
});

describe('history', () => {
  it('lists finished workouts and edits a set, deletes it with Undo, and deletes the workout', async () => {
    const t = createOnboardedRepos();
    const w = previousWorkout(t, BENCH, [
      [80, 8],
      [80, 6],
    ]);
    await renderScreen(<HistoryScreen />, { test: t });
    expect(screen.getByTestId(`history-${w.id}`)).toHaveTextContent(/1 exercise · 2 sets/);
    await fireEvent.press(screen.getByTestId(`history-${w.id}`));
    expect(mockRouter.push).toHaveBeenCalledWith(`/history/${w.id}`);
    await screen.unmount();

    await renderScreen(<SessionScreen workoutId={w.id} />, { test: t });
    expectAccessibleControls();
    const sets = () => t.repos.workouts.detail(w.id)?.exercises[0]?.sets ?? [];

    await fireEvent.press(screen.getByLabelText('Set 2: 80 kg × 6. Edit'));
    await fireEvent.press(screen.getByTestId('edit-reps-inc'));
    await fireEvent.press(screen.getByTestId('edit-save'));
    expect(sets().map((s) => s.reps)).toEqual([8, 7]);

    await fireEvent.press(screen.getByLabelText('Set 1: 80 kg × 8. Edit'));
    await fireEvent.press(screen.getByTestId('edit-delete'));
    expect(sets()).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText('Undo'));
    expect(sets()).toHaveLength(2);

    await fireEvent.press(screen.getByTestId('session-delete'));
    expect(t.repos.workouts.history()).toEqual([]);
    await fireEvent.press(screen.getByLabelText('Undo'));
    expect(t.repos.workouts.history()).toHaveLength(1);
  });

  it('teaches what history is for when empty', async () => {
    await renderScreen(<HistoryScreen />, { test: createOnboardedRepos() });
    expect(screen.getByText('No workouts yet')).toBeOnTheScreen();
  });
});

describe('exercises', () => {
  it('searches the library and adds the pick to the workout', async () => {
    const t = createOnboardedRepos();
    const { workout } = startWith(t, []);
    await renderScreen(<ExercisePickerScreen target={{ to: 'workout', id: workout.id }} />, {
      test: t,
    });
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'bench barbell');
    expect(screen.getByText('Bench press (barbell)')).toBeOnTheScreen();
    expect(screen.queryByText('Squat (barbell)')).toBeNull();
    await fireEvent.press(screen.getByText('Bench press (barbell)'));
    expect(t.repos.workouts.detail(workout.id)?.exercises.map((e) => e.exerciseId)).toEqual([
      BENCH,
    ]);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('offers to create an exercise that is not there, and adds it where it was asked for', async () => {
    const t = createOnboardedRepos();
    const routine = t.repos.routines.create('Legs');
    await renderScreen(<ExercisePickerScreen target={{ to: 'routine', id: routine.id }} />, {
      test: t,
    });
    await fireEvent.changeText(screen.getByTestId('picker-search'), 'Zercher squat');
    expect(screen.getByText('Nothing called “Zercher squat”.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Create “Zercher squat”'));
    expect(mockRouter.push).toHaveBeenCalledWith(
      `/exercises/new?to=routine&id=${routine.id}&name=Zercher+squat`,
    );
    await screen.unmount();

    await renderScreen(
      <ExerciseFormScreen target={{ to: 'routine', id: routine.id }} initialName="Zercher squat" />,
      { test: t },
    );
    expectAccessibleControls();
    await fireEvent.press(screen.getByLabelText('Equipment: Barbell'));
    await fireEvent.press(screen.getByLabelText('Movement: Squat'));
    await fireEvent.press(screen.getByLabelText('Main muscles: Quads'));
    await fireEvent.press(screen.getByTestId('custom-save'));

    const [item] = t.repos.routines.items(routine.id);
    const created = t.repos.exercises.get(item?.exerciseId ?? '');
    expect(created).toMatchObject({ name: 'Zercher squat', isCustom: true, pattern: 'squat' });
    expect(created?.muscles).toEqual([{ muscle: 'quads', role: 'primary' }]);
    expect(mockRouter.dismiss).toHaveBeenCalledWith(2);
  });

  it('requires a name for a custom exercise', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<ExerciseFormScreen />, { test: t });
    await fireEvent.press(screen.getByTestId('custom-save'));
    expect(screen.getByText(/Give it a name\./)).toBeOnTheScreen();
    expect(t.repos.exercises.list().some((e) => e.isCustom)).toBe(false);
  });

  it('shows built-in exercises read-only, in the chosen language', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<ExerciseFormScreen exerciseId={BENCH} />, { test: t, language: 'sv' });
    expect(screen.getAllByText('Bänkpress (skivstång)').length).toBeGreaterThan(0);
    expect(screen.getByText(/Inbyggda övningar kan inte ändras/)).toBeOnTheScreen();
  });
});

describe('routines', () => {
  it('edits sets, reps and supersets, removes with Undo, and starts the routine', async () => {
    const t = createOnboardedRepos();
    const routine = t.repos.routines.create('Push');
    const bench = t.repos.routines.addExercise(routine.id, BENCH);
    const fly = t.repos.routines.addExercise(routine.id, seededExerciseId('cable_fly'));
    await renderScreen(<RoutineEditorScreen routineId={routine.id} />, { test: t });
    expectAccessibleControls();
    const items = () => t.repos.routines.items(routine.id);

    await fireEvent.press(screen.getByTestId(`sets-${bench.id}-inc`));
    await fireEvent.press(screen.getByTestId(`repmin-${bench.id}-dec`));
    await fireEvent.press(screen.getByTestId(`superset-${fly.id}`));
    expect(items()[0]).toMatchObject({ targetSets: 4, repMin: 7, repMax: 12 });
    expect(items()[1]?.supersetGroup).toBe(items()[0]?.supersetGroup);

    await fireEvent.press(screen.getByTestId(`remove-${fly.id}`));
    expect(items()).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText('Undo'));
    expect(items()).toHaveLength(2);

    await fireEvent.press(screen.getByTestId('routine-start'));
    const active = t.repos.workouts.active();
    expect(active?.title).toBe('Push');
    expect(t.repos.workouts.detail(active?.id ?? '')?.exercises[0]).toMatchObject({
      exerciseId: BENCH,
      targetSets: 4,
      repMin: 7,
    });
    expect(mockRouter.replace).toHaveBeenCalledWith('/workout');
  });
});

describe('training settings and export', () => {
  it('switches the effort scale and the plates you have', async () => {
    const t = createOnboardedRepos();
    await renderScreen(<TrainingSettingsScreen />, { test: t });
    expectAccessibleControls();
    await fireEvent.press(screen.getByLabelText(/^RPE: rate of perceived exertion/));
    await fireEvent.press(screen.getByLabelText('Plates you have: 1.25 kg plates'));
    expect(t.repos.settings.get()).toMatchObject({
      effortScale: 'rpe',
      platesKg: [25, 20, 15, 10, 5, 2.5],
    });
    expect(await screen.findByTestId('alerts-status')).toHaveTextContent(/^On:/);
  });

  it('exports everything as one JSON file through the share sheet', async () => {
    const t = createOnboardedRepos();
    previousWorkout(t, BENCH, [[80, 8]]);
    await renderScreen(<MoreScreen />, { test: t });
    await fireEvent.press(screen.getByTestId('row-export'));

    expect(shareJsonFile).toHaveBeenCalledTimes(1);
    const [fileName, json, title] = jest.mocked(shareJsonFile).mock.calls[0] ?? [];
    expect(fileName).toBe('fitness-export-2026-12-22.json');
    expect(title).toBe('Export your data');
    const file = exportFileSchema.parse(JSON.parse(json ?? ''));
    expect(file.tables.set_entry).toHaveLength(1);
    expect(file.tables.profile).toHaveLength(1);
  });
});
