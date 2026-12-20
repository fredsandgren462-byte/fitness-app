import { brzycki, E1RM_MAX_REPS, epley, setE1rm } from './e1rm';
import { suggestProgression, progressionStepKg, type ProgressionExercise } from './progression';
import { detectPrs, setPrs, type PrSession, type PrSet } from './prs';
import { sessionStat } from './stats';
import { deloadLoadKg, detectStall, type StallPoint } from './stalls';
import type { LoggedSet, SetType } from './types';
import {
  hardSetsByMuscle,
  isHardSet,
  volumeLoadKg,
  volumeStatus,
  WEEKLY_HARD_SETS,
} from './volume';
import type { DayKey } from '../time/dayKey';

const set = (
  loadKg: number | null,
  reps: number | null,
  setType: SetType = 'working',
  effort: { rir?: number; rpe?: number } = {},
): LoggedSet => ({
  setType,
  loadKg,
  reps,
  durationS: null,
  distanceM: null,
  rir: effort.rir ?? null,
  rpe: effort.rpe ?? null,
});

let nextId = 0;
const prSet = (loadKg: number, reps: number, setType: SetType = 'working'): PrSet => ({
  ...set(loadKg, reps, setType),
  id: `s${++nextId}`,
  completedAt: nextId,
});
const session = (day: number, sets: PrSet[], bodyweightKg: number | null = null): PrSession => ({
  workoutId: `w${day}`,
  startedAt: day * 86_400_000,
  bodyweightKg,
  sets,
});

describe('e1RM', () => {
  it('uses Epley and Brzycki as published', () => {
    expect(epley(100, 5)).toBeCloseTo(116.67, 2);
    expect(brzycki(100, 5)).toBeCloseTo(112.5, 2);
    expect(epley(100, 10)).toBeCloseTo(133.33, 2);
    expect(brzycki(100, 10)).toBeCloseTo(133.33, 2); // the two agree at 10 reps
  });
  it('a single rep is the lift itself', () => {
    expect(epley(140, 1)).toBe(140);
    expect(brzycki(140, 1)).toBe(140);
  });
  it('rejects nonsense input', () => {
    expect(() => epley(0, 5)).toThrow(RangeError);
    expect(() => epley(100, 2.5)).toThrow(RangeError);
    expect(() => brzycki(20, 37)).toThrow(RangeError);
  });
  it('counts only working sets of up to 10 reps with a known load', () => {
    expect(setE1rm({ setType: 'working', effectiveLoadKg: 100, reps: E1RM_MAX_REPS })).toBeCloseTo(
      133.33,
      2,
    );
    expect(setE1rm({ setType: 'working', effectiveLoadKg: 100, reps: 11 })).toBeNull();
    expect(setE1rm({ setType: 'warmup', effectiveLoadKg: 100, reps: 5 })).toBeNull();
    expect(setE1rm({ setType: 'working', effectiveLoadKg: null, reps: 5 })).toBeNull();
  });
});

describe('hard sets and weekly volume', () => {
  it('leaves out warm-ups and sets logged as easy', () => {
    expect(isHardSet(set(60, 10, 'warmup'))).toBe(false);
    expect(isHardSet(set(80, 8))).toBe(true);
    expect(isHardSet(set(80, 8, 'working', { rir: 4 }))).toBe(true);
    expect(isHardSet(set(80, 8, 'working', { rir: 5 }))).toBe(false);
    expect(isHardSet(set(80, 8, 'working', { rpe: 6 }))).toBe(true);
    expect(isHardSet(set(80, 8, 'working', { rpe: 5 }))).toBe(false);
    expect(isHardSet(set(60, 12, 'drop'))).toBe(true);
  });

  it('counts primary muscles 1 and secondary muscles ½ per hard set', () => {
    const bench = {
      sets: [set(60, 10, 'warmup'), set(80, 8), set(80, 8), set(80, 7)],
      muscles: [
        { muscle: 'chest', role: 'primary' },
        { muscle: 'triceps', role: 'secondary' },
      ] as const,
    };
    const pushdown = {
      sets: [set(30, 12), set(30, 12)],
      muscles: [{ muscle: 'triceps', role: 'primary' }] as const,
    };
    expect(hardSetsByMuscle([bench, pushdown])).toEqual({ chest: 3, triceps: 3.5 });
    expect(hardSetsByMuscle([])).toEqual({});
  });

  it('compares the week with the 10–20 set range', () => {
    expect(WEEKLY_HARD_SETS).toEqual({ min: 10, max: 20 });
    expect(volumeStatus(9.5)).toBe('below');
    expect(volumeStatus(10)).toBe('within');
    expect(volumeStatus(20)).toBe('within');
    expect(volumeStatus(20.5)).toBe('above');
  });

  it('adds up volume load with body weight for body-weight lifts', () => {
    expect(volumeLoadKg('external', [set(60, 10, 'warmup'), set(80, 8), set(80, 6)], null)).toBe(
      1120,
    );
    expect(volumeLoadKg('bodyweight_plus', [set(10, 5), set(0, 8)], 80)).toBe(90 * 5 + 80 * 8);
    expect(volumeLoadKg('assisted', [set(30, 10)], 80)).toBe(500);
    expect(volumeLoadKg('bodyweight_plus', [set(10, 5)], null)).toBeNull();
    expect(volumeLoadKg('external', [], null)).toBeNull();
  });
});

describe('sessionStat', () => {
  it('summarises a strength session (warm-ups left out)', () => {
    const s = sessionStat('external', [set(100, 1, 'warmup'), set(80, 8), set(85, 5)], null);
    expect(s.bestE1rmKg).toBeCloseTo(80 * (1 + 8 / 30), 5); // 101.3 beats 85 × 5 (99.2)
    expect(s.bestE1rmBrzyckiKg).toBeCloseTo((80 * 36) / 29, 5);
    expect(s.topLoadKg).toBe(85);
    expect(s.topReps).toBe(5);
    expect(s.hardSets).toBe(2);
    expect(s.workingSets).toBe(2);
    expect(s.volumeKg).toBe(80 * 8 + 85 * 5);
  });

  it('uses body weight for body-weight and assisted lifts, and least assistance as the top load', () => {
    const pull = sessionStat('bodyweight_plus', [set(0, 10), set(10, 6)], 80);
    expect(pull.bestE1rmKg).toBeCloseTo(Math.max(80 * (1 + 10 / 30), 90 * (1 + 6 / 30)), 5);
    expect(pull.topLoadKg).toBe(10);
    const assisted = sessionStat('assisted', [set(30, 8), set(20, 6)], 80);
    expect(assisted.topLoadKg).toBe(20);
    expect(sessionStat('bodyweight_plus', [set(10, 6)], null).bestE1rmKg).toBeNull();
  });

  it('handles empty sessions and timed / cardio work', () => {
    expect(sessionStat('external', [], null)).toMatchObject({
      bestE1rmKg: null,
      topLoadKg: null,
      volumeKg: null,
      hardSets: 0,
    });
    const plank = sessionStat(
      'time',
      [
        { ...set(null, null), durationS: 45 },
        { ...set(null, null), durationS: 60 },
      ],
      null,
    );
    expect(plank).toMatchObject({ bestDurationS: 60, volumeKg: null, bestE1rmKg: null });
    const run = sessionStat(
      'distance_time',
      [{ ...set(null, null), distanceM: 5000, durationS: 1500 }],
      null,
    );
    expect(run.totalDistanceM).toBe(5000);
  });
});

describe('detectPrs', () => {
  it('with no history or a single session, finds nothing to beat', () => {
    expect(detectPrs('external', [])).toEqual([]);
    expect(detectPrs('external', [session(1, [prSet(80, 8), prSet(85, 5)])])).toEqual([]);
  });

  it('finds each kind of record, with what it beat', () => {
    const events = detectPrs('external', [
      session(1, [prSet(80, 8), prSet(80, 8), prSet(80, 7)]),
      session(3, [prSet(60, 12, 'warmup'), prSet(82.5, 6), prSet(80, 9), prSet(80, 8)]),
    ]);
    const byKind = Object.fromEntries(events.map((e) => [e.kind, e]));
    expect(Object.keys(byKind).sort()).toEqual([
      'e1rm',
      'max_load',
      'reps_at_load',
      'session_volume',
    ]);
    expect(byKind.max_load).toMatchObject({ value: 82.5, previous: 80, loadKg: 82.5, reps: 6 });
    // 9 reps at 80 kg beats 8 at 80 kg or heavier.
    expect(byKind.reps_at_load).toMatchObject({ value: 9, previous: 8, loadKg: 80 });
    expect(byKind.e1rm?.value).toBeCloseTo(80 * (1 + 9 / 30), 5);
    expect(byKind.e1rm?.previous).toBeCloseTo(80 * (1 + 8 / 30), 5);
    expect(byKind.session_volume).toMatchObject({
      value: 82.5 * 6 + 80 * 9 + 80 * 8,
      previous: 80 * 23,
      setId: null,
    });
  });

  it('never counts warm-ups, even heavy ones', () => {
    const events = detectPrs('external', [
      session(1, [prSet(80, 8)]),
      session(2, [prSet(100, 3, 'warmup'), prSet(80, 8)]),
    ]);
    expect(events).toEqual([]);
  });

  it('does not call more reps at a lighter weight a record when a heavier set had more', () => {
    const events = detectPrs('external', [
      session(1, [prSet(100, 10)]),
      session(2, [prSet(90, 9)]),
    ]);
    expect(events).toEqual([]);
  });

  it('works across gaps of weeks (records are about the best ever, not the recent best)', () => {
    const events = detectPrs('external', [
      session(1, [prSet(100, 5)]),
      session(60, [prSet(90, 5)]),
      session(67, [prSet(95, 5)]),
    ]);
    expect(events).toEqual([]);
  });

  it('treats less assistance as heavier, and uses the session body weight for e1RM', () => {
    const events = detectPrs('assisted', [
      session(1, [prSet(30, 8)], 80),
      session(3, [prSet(25, 8)], 80),
    ]);
    expect(events.find((e) => e.kind === 'max_load')).toMatchObject({ value: 25, previous: 30 });
    expect(events.find((e) => e.kind === 'e1rm')?.value).toBeCloseTo(55 * (1 + 8 / 30), 5);
    // Without a body weight, only the load-as-logged records can be judged.
    const noBw = detectPrs('bodyweight_plus', [
      session(1, [prSet(0, 8)]),
      session(3, [prSet(0, 10)]),
    ]);
    expect(noBw.map((e) => e.kind)).toEqual(['reps_at_load']);
  });

  it('has no load records for timed or cardio exercises', () => {
    expect(detectPrs('time', [session(1, [prSet(0, 1)]), session(2, [prSet(0, 2)])])).toEqual([]);
  });
});

describe('setPrs (while logging)', () => {
  const history = [session(1, [prSet(80, 8), prSet(80, 8)])];

  it('celebrates a set that beats every earlier session and every earlier set today', () => {
    const first = prSet(82.5, 8);
    const prs = setPrs('external', history, { bodyweightKg: null, before: [], set: first });
    expect(prs.map((p) => p.kind).sort()).toEqual(['e1rm', 'max_load']);
    // The same weight again today is not a new heaviest lift.
    const again = setPrs('external', history, {
      bodyweightKg: null,
      before: [first],
      set: prSet(82.5, 8),
    });
    expect(again.map((p) => p.kind)).toEqual(['session_volume']);
  });

  it('reports more reps at a weight, with the number it beat', () => {
    const prs = setPrs('external', history, { bodyweightKg: null, before: [], set: prSet(80, 10) });
    expect(prs.find((p) => p.kind === 'reps_at_load')).toMatchObject({ value: 10, previous: 8 });
  });

  it('is quiet the first time an exercise is done, and for warm-ups', () => {
    expect(setPrs('external', [], { bodyweightKg: null, before: [], set: prSet(100, 5) })).toEqual(
      [],
    );
    expect(
      setPrs('external', history, { bodyweightKg: null, before: [], set: prSet(120, 3, 'warmup') }),
    ).toEqual([]);
  });
});

describe('suggestProgression', () => {
  const bench: ProgressionExercise = {
    loadType: 'external',
    region: 'upper',
    pattern: 'push_h',
    equipment: 'barbell',
    incrementKg: null,
  };
  const squat: ProgressionExercise = { ...bench, region: 'lower', pattern: 'squat' };
  const inc = { upperKg: 2.5, lowerKg: 5 };
  const base = { repMin: 8, repMax: 10, targetSets: 3, increments: inc };

  it('adds weight when every set hit the top of the range', () => {
    const p = suggestProgression({
      ...base,
      exercise: bench,
      last: [set(60, 10, 'warmup'), set(80, 10), set(80, 10), set(80, 10)],
    });
    expect(p).toEqual({
      kind: 'increase',
      fromKg: 80,
      toKg: 82.5,
      stepKg: 2.5,
      reps: [10, 10, 10],
      repMin: 8,
      repMax: 10,
      defaultRange: false,
    });
    expect(
      suggestProgression({
        ...base,
        exercise: squat,
        last: [set(100, 10), set(100, 10), set(100, 10)],
      }),
    ).toMatchObject({ toKg: 105 });
  });

  it('holds the weight while reps are still building, or a set fell short', () => {
    expect(
      suggestProgression({ ...base, exercise: bench, last: [set(80, 10), set(80, 9), set(80, 8)] }),
    ).toMatchObject({ kind: 'hold', reason: 'in_range', loadKg: 80, reps: [10, 9, 8] });
    expect(
      suggestProgression({
        ...base,
        exercise: bench,
        last: [set(80, 10), set(80, 10), set(80, 7)],
      }),
    ).toMatchObject({ kind: 'hold', reason: 'below_min' });
    expect(
      suggestProgression({ ...base, exercise: bench, last: [set(80, 10), set(80, 10)] }),
    ).toMatchObject({ kind: 'hold', reason: 'too_few_sets', targetSets: 3 });
  });

  it('uses the default 8–12 when there is no range, and says so', () => {
    expect(
      suggestProgression({
        exercise: bench,
        repMin: null,
        repMax: null,
        targetSets: null,
        increments: inc,
        last: [set(80, 12), set(80, 12)],
      }),
    ).toMatchObject({ kind: 'increase', repMin: 8, repMax: 12, defaultRange: true });
  });

  it('removes assistance on assisted lifts, never below zero', () => {
    const assisted = { ...bench, loadType: 'assisted' as const, equipment: 'machine' as const };
    expect(
      suggestProgression({
        ...base,
        exercise: assisted,
        last: [set(20, 10), set(20, 10), set(20, 10)],
      }),
    ).toMatchObject({ kind: 'increase', fromKg: 20, toKg: 17.5 });
    expect(
      suggestProgression({
        ...base,
        exercise: assisted,
        last: [set(0, 10), set(0, 10), set(0, 10)],
      }),
    ).toMatchObject({ kind: 'hold' });
  });

  it('does not apply without history or to timed and cardio work', () => {
    expect(suggestProgression({ ...base, exercise: bench, last: [] })).toBeNull();
    expect(
      suggestProgression({ ...base, exercise: bench, last: [set(60, 10, 'warmup')] }),
    ).toBeNull();
    expect(
      suggestProgression({
        ...base,
        exercise: { ...bench, loadType: 'time' },
        last: [set(null, null)],
      }),
    ).toBeNull();
  });

  it('steps by the equipment when weights come in fixed sizes', () => {
    expect(progressionStepKg({ ...bench, equipment: 'dumbbell' }, inc)).toBe(2);
    expect(progressionStepKg({ ...bench, incrementKg: 1.25 }, inc)).toBe(1.25);
    expect(progressionStepKg({ ...bench, region: 'full', pattern: 'hinge' }, inc)).toBe(5);
    expect(progressionStepKg({ ...bench, region: 'full', pattern: 'push_v' }, inc)).toBe(2.5);
  });
});

describe('detectStall', () => {
  const p = (day: string, e1rmKg: number): StallPoint => ({ dayKey: day as DayKey, e1rmKg });

  it('is quiet with no history, a single session, or steady gains', () => {
    expect(detectStall([])).toBeNull();
    expect(detectStall([p('2026-11-01', 100)])).toBeNull();
    expect(
      detectStall([
        p('2026-11-01', 100),
        p('2026-11-08', 101),
        p('2026-11-15', 102),
        p('2026-11-29', 103),
      ]),
    ).toBeNull();
  });

  it('flags ≥ 3 sessions over ≥ 21 days without beating the best, and suggests a deload', () => {
    const points = [
      p('2026-11-01', 100),
      p('2026-11-08', 99),
      p('2026-11-15', 100),
      p('2026-11-22', 98),
    ];
    expect(detectStall(points)).toEqual({
      bestKg: 100,
      bestDay: '2026-11-01',
      sessionsSince: 3,
      daysSince: 21,
      suggestion: 'deload',
    });
    // Two weeks is not enough time, even with many sessions.
    expect(
      detectStall([
        p('2026-11-01', 100),
        p('2026-11-04', 99),
        p('2026-11-08', 99),
        p('2026-11-12', 99),
      ]),
    ).toBeNull();
  });

  it('suggests a variation when a lighter session has not helped', () => {
    const stall = detectStall([
      p('2026-11-01', 100),
      p('2026-11-08', 99),
      p('2026-11-15', 88),
      p('2026-11-22', 99.5),
    ]);
    expect(stall?.suggestion).toBe('variation');
  });

  it('restarts after a break of more than two weeks', () => {
    expect(
      detectStall([
        p('2026-09-01', 110),
        p('2026-10-01', 95),
        p('2026-10-08', 96),
        p('2026-10-15', 97),
        p('2026-10-25', 98),
      ]),
    ).toBeNull();
  });

  it('rounds the deload weight down to a loadable step', () => {
    expect(deloadLoadKg(100, 2.5)).toBe(90);
    expect(deloadLoadKg(82.5, 2.5)).toBe(72.5);
    expect(deloadLoadKg(30, 2)).toBe(26);
    expect(deloadLoadKg(50, 0)).toBe(45);
  });
});
