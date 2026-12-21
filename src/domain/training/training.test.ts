import { DEFAULT_PLATES_KG, defaultIncrementKg, defaultRestS } from './constants';
import { plateLoadout } from './plates';
import { plannedSets, prefillNextSet } from './prefill';
import { adjustRest, formatClock, restEndsAtMs, restRemainingS } from './rest';
import { summarizeSets } from './summary';
import {
  moveIndex,
  normalizeSupersetGroups,
  restsAfterSet,
  supersetLabels,
  toggleSupersetWithPrevious,
} from './supersets';
import { effectiveLoadKg, isLoggable, type LoggedSet, type SetType } from './types';

const set = (
  loadKg: number | null,
  reps: number | null,
  setType: SetType = 'working',
): LoggedSet => ({
  setType,
  loadKg,
  reps,
  durationS: null,
  distanceM: null,
  rir: null,
  rpe: null,
});

describe('plateLoadout', () => {
  it('loads 100 kg on a 20 kg bar as 25 + 15 per side', () => {
    expect(plateLoadout(100, 20, DEFAULT_PLATES_KG)).toEqual({
      perSide: [
        { plateKg: 25, count: 1 },
        { plateKg: 15, count: 1 },
      ],
      totalKg: 100,
      exact: true,
      shortByKg: 0,
      belowBar: false,
    });
  });

  it('uses the fewest plates, including repeats', () => {
    expect(plateLoadout(140, 20, DEFAULT_PLATES_KG).perSide).toEqual([
      { plateKg: 25, count: 2 },
      { plateKg: 10, count: 1 },
    ]);
    expect(plateLoadout(22.5, 20, DEFAULT_PLATES_KG).perSide).toEqual([
      { plateKg: 1.25, count: 1 },
    ]);
  });

  it('finds exact loads that largest-first would miss', () => {
    // {15, 10}: 20 per side is 10 + 10; greedy would take 15 and get stuck.
    const r = plateLoadout(60, 20, [15, 10]);
    expect(r.perSide).toEqual([{ plateKg: 10, count: 2 }]);
    expect(r.exact).toBe(true);
  });

  it('reports the closest lighter load when the target cannot be made', () => {
    const r = plateLoadout(101, 20, DEFAULT_PLATES_KG);
    expect(r.totalKg).toBe(100);
    expect(r.exact).toBe(false);
    expect(r.shortByKg).toBeCloseTo(1);
  });

  it('handles the empty bar, lighter-than-bar targets and no plates', () => {
    expect(plateLoadout(20, 20, DEFAULT_PLATES_KG)).toMatchObject({
      perSide: [],
      exact: true,
      belowBar: false,
    });
    expect(plateLoadout(15, 20, DEFAULT_PLATES_KG)).toMatchObject({
      perSide: [],
      belowBar: true,
      exact: false,
    });
    expect(plateLoadout(60, 20, [])).toMatchObject({ perSide: [], totalKg: 20, shortByKg: 40 });
  });

  it('works with fractional plates and other bars', () => {
    expect(plateLoadout(16, 15, [0.5]).perSide).toEqual([{ plateKg: 0.5, count: 1 }]);
    expect(plateLoadout(30, 10, [5, 2.5]).perSide).toEqual([{ plateKg: 5, count: 2 }]);
  });
});

describe('prefillNextSet', () => {
  const previous = [set(60, 10, 'warmup'), set(80, 8), set(80, 8), set(80, 7)];

  it('copies the same set from last time, matching by set type', () => {
    expect(prefillNextSet({ loadType: 'external', today: [], previous, repMin: 8 })).toMatchObject({
      loadKg: 80,
      reps: 8,
      source: 'previous',
    });
    const today = [set(60, 10, 'warmup'), set(80, 8), set(80, 8)];
    expect(prefillNextSet({ loadType: 'external', today, previous, repMin: 8 })).toMatchObject({
      loadKg: 80,
      reps: 7,
    });
    expect(
      prefillNextSet({ loadType: 'external', today: [], previous, repMin: 8, setType: 'warmup' }),
    ).toMatchObject({ loadKg: 60, reps: 10, setType: 'warmup' });
  });

  it('carries a weight change made today forward to later sets', () => {
    const today = [set(82.5, 8)];
    expect(prefillNextSet({ loadType: 'external', today, previous, repMin: 8 })).toMatchObject({
      loadKg: 82.5,
      reps: 8,
    });
  });

  it('repeats the last set once past last time’s set count', () => {
    const today = [set(80, 8), set(80, 8), set(80, 7)];
    expect(prefillNextSet({ loadType: 'external', today, previous, repMin: 8 })).toMatchObject({
      loadKg: 80,
      reps: 7,
      source: 'today',
    });
  });

  it('falls back to last time’s last set of that type, then the routine', () => {
    expect(
      prefillNextSet({
        loadType: 'external',
        today: [],
        previous: [set(70, 5, 'drop')],
        repMin: 8,
        setType: 'drop',
      }),
    ).toMatchObject({ loadKg: 70, reps: 5 });
    expect(prefillNextSet({ loadType: 'external', today: [], previous: [], repMin: 8 })).toEqual({
      setType: 'working',
      source: 'routine',
      loadKg: null,
      reps: 8,
      durationS: null,
      distanceM: null,
    });
  });

  it('uses a progression step for every working set, but keeps a weight changed today', () => {
    const previous = [set(80, 10), set(80, 10), set(80, 10)];
    const progression = { loadKg: 82.5, reps: 8 };
    const input = { loadType: 'external' as const, previous, repMin: 8, progression };
    expect(prefillNextSet({ ...input, today: [] })).toMatchObject({
      loadKg: 82.5,
      reps: 8,
      source: 'progression',
    });
    expect(prefillNextSet({ ...input, today: [set(82.5, 8)] })).toMatchObject({
      loadKg: 82.5,
      reps: 8,
    });
    expect(prefillNextSet({ ...input, today: [set(85, 8)] })).toMatchObject({
      loadKg: 85,
      reps: 8,
    });
    // Warm-ups follow their own history.
    expect(
      prefillNextSet({ ...input, today: [], previous: [set(40, 10, 'warmup')], setType: 'warmup' }),
    ).toMatchObject({ loadKg: 40, reps: 10, source: 'previous' });
  });

  it('starts the first working set from the last warm-up when there is no working history', () => {
    const today = [set(40, 8, 'warmup'), set(60, 5, 'warmup')];
    expect(prefillNextSet({ loadType: 'external', today, previous: [], repMin: 8 })).toEqual({
      setType: 'working',
      source: 'today',
      loadKg: 60,
      reps: 5,
      durationS: null,
      distanceM: null,
    });
    // Last time's working sets still win over today's warm-ups.
    expect(
      prefillNextSet({ loadType: 'external', today, previous: [set(80, 8)], repMin: 8 }),
    ).toMatchObject({ loadKg: 80, reps: 8, source: 'previous' });
  });

  it('with no history at all, leaves fields empty (0 added weight for body-weight lifts)', () => {
    expect(
      prefillNextSet({ loadType: 'external', today: [], previous: [], repMin: null }),
    ).toMatchObject({
      loadKg: null,
      reps: null,
      source: 'empty',
    });
    expect(
      prefillNextSet({ loadType: 'bodyweight_plus', today: [], previous: [], repMin: 5 }),
    ).toMatchObject({
      loadKg: 0,
      reps: 5,
    });
    expect(prefillNextSet({ loadType: 'time', today: [], previous: [], repMin: 8 })).toMatchObject({
      loadKg: null,
      reps: null,
      durationS: null,
      source: 'empty',
    });
  });

  it('copies duration and distance for cardio', () => {
    const prev: LoggedSet = { ...set(null, null), durationS: 1200, distanceM: 5000 };
    expect(
      prefillNextSet({ loadType: 'distance_time', today: [], previous: [prev], repMin: null }),
    ).toMatchObject({
      durationS: 1200,
      distanceM: 5000,
    });
  });
});

describe('plannedSets', () => {
  it('lists the remaining planned sets with their pre-fill', () => {
    const previous = [set(80, 8), set(80, 8), set(80, 7)];
    const plan = plannedSets({
      loadType: 'external',
      today: [set(80, 8)],
      previous,
      repMin: 8,
      targetSets: 4,
    });
    expect(plan.map((d) => [d.loadKg, d.reps])).toEqual([
      [80, 8],
      [80, 7],
      [80, 7],
    ]);
  });

  it('is empty without a target or once the target is reached', () => {
    expect(
      plannedSets({ loadType: 'external', today: [], previous: [], repMin: 8, targetSets: null }),
    ).toEqual([]);
    expect(
      plannedSets({
        loadType: 'external',
        today: [set(80, 8)],
        previous: [],
        repMin: 8,
        targetSets: 1,
      }),
    ).toEqual([]);
  });
});

describe('summarizeSets', () => {
  it('groups consecutive sets at the same weight and skips warm-ups', () => {
    expect(
      summarizeSets('external', [set(60, 10, 'warmup'), set(80, 8), set(80, 8), set(82.5, 6)]),
    ).toEqual({
      kind: 'load',
      groups: [
        { loadKg: 80, reps: [8, 8] },
        { loadKg: 82.5, reps: [6] },
      ],
    });
  });

  it('shows warm-ups when they are all there is, and "none" for no sets', () => {
    expect(summarizeSets('external', [set(40, 10, 'warmup')])).toEqual({
      kind: 'load',
      groups: [{ loadKg: 40, reps: [10] }],
    });
    expect(summarizeSets('external', [])).toEqual({ kind: 'none' });
  });

  it('treats missing added weight as body weight only', () => {
    expect(summarizeSets('bodyweight_plus', [set(null, 12), set(0, 10)])).toEqual({
      kind: 'load',
      groups: [{ loadKg: 0, reps: [12, 10] }],
    });
  });

  it('summarises timed and distance sets', () => {
    const t = { ...set(null, null), durationS: 60 };
    expect(summarizeSets('time', [t, t])).toEqual({ kind: 'time', durationsS: [60, 60] });
    const d = { ...set(null, null), durationS: 1500, distanceM: 5000 };
    expect(summarizeSets('distance_time', [d])).toEqual({
      kind: 'distance',
      items: [{ distanceM: 5000, durationS: 1500 }],
    });
  });
});

describe('rest timer', () => {
  const t0 = Date.parse('2026-12-20T10:00:00Z');
  const timer = { startedAtMs: t0, durationS: 90 };

  it('counts down in whole seconds, rounding up', () => {
    expect(restEndsAtMs(timer)).toBe(t0 + 90_000);
    expect(restRemainingS(timer, t0)).toBe(90);
    expect(restRemainingS(timer, t0 + 89_500)).toBe(1);
    expect(restRemainingS(timer, t0 + 90_000)).toBe(0);
    expect(restRemainingS(timer, t0 + 500_000)).toBe(0);
  });

  it('survives a restart: only the timestamps matter', () => {
    const reopened = { ...timer }; // e.g. read back from the database after force-quit
    expect(restRemainingS(reopened, t0 + 30_000)).toBe(60);
  });

  it('adds and removes time, but never ends in the past', () => {
    expect(adjustRest(timer, 15, t0).durationS).toBe(105);
    expect(adjustRest(timer, -15, t0).durationS).toBe(75);
    expect(adjustRest(timer, -120, t0 + 30_000).durationS).toBe(30);
  });

  it('formats clocks', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(90)).toBe('1:30');
    expect(formatClock(725)).toBe('12:05');
    expect(formatClock(3723)).toBe('1:02:03');
    expect(formatClock(-5)).toBe('0:00');
  });
});

describe('supersets', () => {
  const items = (...g: (string | null)[]) => g.map((supersetGroup) => ({ supersetGroup }));

  it('labels runs of two or more, in order', () => {
    expect(supersetLabels(items('x', 'x', null, 'y', 'y', 'y', 'z'))).toEqual([
      'A',
      'A',
      null,
      'B',
      'B',
      'B',
      null,
    ]);
    expect(supersetLabels([])).toEqual([]);
  });

  it('a group id that appears in two separate places makes two supersets', () => {
    expect(supersetLabels(items('x', 'x', null, 'x', 'x'))).toEqual(['A', 'A', null, 'B', 'B']);
  });

  it('rests only after the last exercise of a superset', () => {
    const list = items('x', 'x', null);
    expect(restsAfterSet(list, 0)).toBe(false);
    expect(restsAfterSet(list, 1)).toBe(true);
    expect(restsAfterSet(list, 2)).toBe(true);
  });

  it('clears single-member groups', () => {
    expect(normalizeSupersetGroups(items('x', null, 'y', 'y', 'z'))).toEqual([
      null,
      null,
      'y',
      'y',
      null,
    ]);
  });

  it('joins and leaves the previous exercise’s superset', () => {
    expect(toggleSupersetWithPrevious(items(null, null), 1, true, 'new')).toEqual(['new', 'new']);
    expect(toggleSupersetWithPrevious(items('x', 'x', null), 2, true, 'new')).toEqual([
      'x',
      'x',
      'x',
    ]);
    // Joining brings the item's own partners along.
    expect(toggleSupersetWithPrevious(items(null, 'y', 'y'), 1, true, 'new')).toEqual([
      'new',
      'new',
      'new',
    ]);
    // Leaving the middle of A-B-C leaves no orphans.
    expect(toggleSupersetWithPrevious(items('x', 'x', 'x'), 1, false, 'n')).toEqual([
      null,
      null,
      null,
    ]);
    const split = toggleSupersetWithPrevious(items('x', 'x', 'x', 'x'), 2, false, 'n');
    expect(split[2]).toBeNull();
    expect(supersetLabels(split.map((supersetGroup) => ({ supersetGroup })))).toEqual([
      'A',
      'A',
      null,
      null,
    ]);
    expect(toggleSupersetWithPrevious(items(null), 0, true, 'n')).toEqual([null]);
  });

  it('moves items within bounds', () => {
    expect(moveIndex(3, 1, -1)).toEqual([1, 0, 2]);
    expect(moveIndex(3, 2, 1)).toEqual([0, 1, 2]);
    expect(moveIndex(3, 0, -1)).toEqual([0, 1, 2]);
  });
});

describe('load types', () => {
  it('knows when a set is complete enough to log', () => {
    expect(isLoggable('external', { loadKg: 80, reps: 8, durationS: null, distanceM: null })).toBe(
      true,
    );
    expect(
      isLoggable('external', { loadKg: null, reps: 8, durationS: null, distanceM: null }),
    ).toBe(false);
    expect(isLoggable('external', { loadKg: 0, reps: 8, durationS: null, distanceM: null })).toBe(
      false,
    );
    expect(
      isLoggable('external', { loadKg: 80, reps: 7.5, durationS: null, distanceM: null }),
    ).toBe(false);
    expect(
      isLoggable('bodyweight_plus', { loadKg: 0, reps: 8, durationS: null, distanceM: null }),
    ).toBe(true);
    expect(isLoggable('time', { loadKg: null, reps: null, durationS: 60, distanceM: null })).toBe(
      true,
    );
    expect(
      isLoggable('distance_time', { loadKg: null, reps: null, durationS: 60, distanceM: null }),
    ).toBe(false);
  });

  it('computes the load moved for body-weight and assisted lifts', () => {
    expect(effectiveLoadKg('external', 80, 85)).toBe(80);
    expect(effectiveLoadKg('bodyweight_plus', 10, 85)).toBe(95);
    expect(effectiveLoadKg('bodyweight_plus', null, 85)).toBe(85);
    expect(effectiveLoadKg('assisted', 25, 85)).toBe(60);
    expect(effectiveLoadKg('assisted', 100, 85)).toBe(0);
    expect(effectiveLoadKg('bodyweight_plus', 10, null)).toBeNull();
    expect(effectiveLoadKg('time', null, 85)).toBeNull();
  });

  it('has defaults for rest and increments', () => {
    const s = { restCompoundS: 120, restIsolationS: 90 };
    expect(defaultRestS('squat', s)).toBe(120);
    expect(defaultRestS('isolation', s)).toBe(90);
    expect(defaultRestS('core', s)).toBe(90);
    expect(defaultRestS('cardio', s)).toBe(0);
    expect(defaultIncrementKg('barbell')).toBe(2.5);
    expect(defaultIncrementKg('dumbbell')).toBe(2);
  });
});
