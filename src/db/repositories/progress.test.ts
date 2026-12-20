import { epley, brzycki } from '@/domain/training/e1rm';
import { createOnboardedRepos, createTestRepos } from '../../../test/db';
import { rebuildDerived } from '../derived/training';
import { seededExerciseId } from '../seed/exerciseCatalog';
import type { SetInput } from './workouts';

const BENCH = seededExerciseId('barbell_bench_press');
const SQUAT = seededExerciseId('back_squat');
const PULL_UP = seededExerciseId('pull_up');
const ASSISTED_PULL_UP = seededExerciseId('assisted_pull_up');
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

type T = ReturnType<typeof createTestRepos>;
const w = (loadKg: number, reps: number, extra: Partial<SetInput> = {}): SetInput => ({
  setType: 'working',
  loadKg,
  reps,
  ...extra,
});
const warm = (loadKg: number, reps: number): SetInput => ({ setType: 'warmup', loadKg, reps });

/** A finished workout at `iso` (UTC) with the given exercises and sets, one minute apart. */
function session(t: T, iso: string, blocks: { ex: string; sets: SetInput[] }[]) {
  t.clock.set(Date.parse(iso));
  const workout = t.repos.workouts.start();
  const logged = [];
  for (const b of blocks) {
    const item = t.repos.workouts.addExercise(workout.id, b.ex);
    for (const s of b.sets) {
      t.clock.set(t.clock.now() + MIN);
      logged.push({ item, ...t.repos.workouts.logSet(item.id, s) });
    }
  }
  t.repos.workouts.finish(workout.id);
  return { workout, logged };
}

/** Every derived row, sorted, so an incremental result can be compared with a rebuild. */
function snapshot(t: T) {
  const all = (sql: string) => t.sqlite.prepare(sql).all();
  return {
    stats: all('select * from exercise_session_stat order by workout_id, exercise_id'),
    prs: all('select * from personal_record order by id'),
    weeks: all('select * from muscle_week_volume order by week_key, muscle'),
  };
}
function expectMatchesRebuild(t: T) {
  const incremental = snapshot(t);
  t.deps.db.transaction((tx) => rebuildDerived(tx as never, t.repos.settings.get().weekStartsOn));
  expect(snapshot(t)).toEqual(incremental);
}

describe('session stats', () => {
  it('stores one row per exercise per workout; warm-ups never count', () => {
    const t = createOnboardedRepos();
    const { workout } = session(t, '2026-12-01T17:00:00Z', [
      { ex: BENCH, sets: [warm(60, 5), warm(100, 1), w(80, 8), w(80, 7, { rir: 1 })] },
    ]);
    const p = t.repos.progress.exercise(BENCH);
    expect(p.sessions).toHaveLength(1);
    expect(p.sessions[0]).toMatchObject({
      workoutId: workout.id,
      dayKey: '2026-12-01',
      topLoadKg: 80,
      topReps: 8,
      workingSets: 2,
      hardSets: 2,
      volumeKg: 80 * 15,
    });
    // The 100 kg warm-up single would be a far higher e1RM: it is ignored.
    expect(p.sessions[0]?.bestE1rmKg).toBeCloseTo(epley(80, 8));
    expect(p.sessions[0]?.bestE1rmBrzyckiKg).toBeCloseTo(brzycki(80, 8));
    expect(p.bests.e1rm?.kg).toBeCloseTo(epley(80, 8));
    expect(p.records).toEqual([]); // a first session is the baseline, not a record
    expect(t.repos.workouts.history()[0]?.prCount).toBe(0);
  });

  it('has no history for an exercise never done', () => {
    const t = createOnboardedRepos();
    const p = t.repos.progress.exercise(SQUAT);
    expect(p).toMatchObject({ sessions: [], records: [], stall: null });
    expect(p.bests).toEqual({
      e1rm: null,
      load: null,
      volume: null,
      durationS: null,
      distanceM: null,
    });
  });
});

describe('personal records', () => {
  it('celebrates records live, stores them, and counts them per workout', () => {
    const t = createOnboardedRepos();
    session(t, '2026-12-01T17:00:00Z', [{ ex: BENCH, sets: [w(80, 8), w(80, 8)] }]);
    const second = session(t, '2026-12-04T17:00:00Z', [
      { ex: BENCH, sets: [warm(90, 3), w(82.5, 8), w(82.5, 6)] },
    ]);
    // The warm-up at 90 kg is heavier than anything before, but warm-ups never count.
    expect(second.logged[0]?.prs).toEqual([]);
    const live = second.logged[1]?.prs.map((p) => p.kind);
    expect(live).toEqual(['max_load', 'e1rm']);
    expect(second.logged[1]?.prs[0]).toMatchObject({ value: 82.5, previous: 80, reps: 8 });
    // The second set beats nothing new (the session volume record is not passed: 82.5×14 < 80×16).
    expect(second.logged[2]?.prs).toEqual([]);

    const records = t.repos.progress.exercise(BENCH).records;
    expect(records.map((r) => r.kind).sort()).toEqual(['e1rm', 'max_load']);
    expect(records.find((r) => r.kind === 'e1rm')).toMatchObject({
      workoutId: second.workout.id,
      value: epley(82.5, 8),
      previous: epley(80, 8),
      setEntryId: second.logged[1]?.set.id,
    });
    expect(t.repos.progress.workoutRecords(second.workout.id)).toHaveLength(2);
    expect(t.repos.workouts.history()[0]?.prCount).toBe(2);
    expectMatchesRebuild(t);
  });

  it('reports a session-volume record once, when the total passes the best', () => {
    const t = createOnboardedRepos();
    session(t, '2026-12-01T17:00:00Z', [{ ex: BENCH, sets: [w(80, 5), w(80, 5)] }]); // 800 kg
    const s = session(t, '2026-12-04T17:00:00Z', [
      { ex: BENCH, sets: [w(80, 5), w(80, 5), w(80, 1), w(80, 1)] },
    ]);
    expect(s.logged.map((l) => l.prs.map((p) => p.kind))).toEqual([[], [], ['session_volume'], []]);
    expect(s.logged[2]?.prs[0]).toMatchObject({ value: 880, previous: 800 });
  });

  it('handles body-weight and assisted loads', () => {
    const t = createOnboardedRepos(); // 86 kg body weight
    session(t, '2026-12-01T17:00:00Z', [
      { ex: PULL_UP, sets: [w(0, 8)] },
      { ex: ASSISTED_PULL_UP, sets: [w(30, 8)] },
    ]);
    const s = session(t, '2026-12-04T17:00:00Z', [
      { ex: PULL_UP, sets: [w(5, 8)] },
      { ex: ASSISTED_PULL_UP, sets: [w(25, 8)] },
    ]);
    // Pull-up: +5 kg is a heavier load; e1RM includes body weight.
    expect(s.logged[0]?.prs.map((p) => p.kind)).toEqual(['max_load', 'e1rm', 'session_volume']);
    expect(t.repos.progress.exercise(PULL_UP).bests.e1rm?.kg).toBeCloseTo(epley(91, 8));
    // Assisted: LESS assistance is the record.
    expect(s.logged[1]?.prs[0]).toMatchObject({ kind: 'max_load', value: 25, previous: 30 });
    expect(t.repos.progress.exercise(ASSISTED_PULL_UP).bests.load).toMatchObject({ kg: 25 });
    expectMatchesRebuild(t);
  });

  it('never celebrates when editing a finished workout, but the record list updates', () => {
    const t = createOnboardedRepos();
    session(t, '2026-12-01T17:00:00Z', [{ ex: BENCH, sets: [w(80, 8)] }]);
    const s = session(t, '2026-12-04T17:00:00Z', [{ ex: BENCH, sets: [w(80, 8)] }]);
    expect(t.repos.progress.exercise(BENCH).records).toEqual([]);
    const later = t.repos.workouts.logSet(s.logged[0]?.item.id as string, w(85, 5));
    expect(later.prs).toEqual([]);
    expect(t.repos.progress.exercise(BENCH).records.map((r) => r.kind)).toContain('max_load');
  });
});

describe('weekly hard sets per muscle', () => {
  it('counts hard sets: primary 1, secondary ½; warm-ups and easy sets never', () => {
    const t = createOnboardedRepos();
    session(t, '2026-12-14T17:00:00Z', [
      {
        ex: BENCH,
        sets: [
          warm(40, 10),
          w(80, 8),
          w(80, 8),
          w(80, 8, { rir: 5 }),
          w(70, 10, { setType: 'drop' }),
        ],
      },
    ]);
    // 2 working + 1 drop are hard; RIR 5 is too easy; the warm-up never counts.
    expect(t.repos.progress.week('2026-12-14' as never)).toEqual({
      chest: 3,
      front_delts: 1.5,
      triceps: 1.5,
    });
    expect(t.repos.progress.weekRange()).toEqual({ current: '2026-12-14', first: '2026-12-14' });
  });

  it('follows removed and restored sets and workouts, and matches a rebuild', () => {
    const t = createOnboardedRepos();
    const a = session(t, '2026-12-07T17:00:00Z', [{ ex: SQUAT, sets: [w(100, 5), w(100, 5)] }]);
    const b = session(t, '2026-12-15T17:00:00Z', [{ ex: SQUAT, sets: [w(105, 5), w(105, 5)] }]);
    const week = (k: string) => t.repos.progress.week(k as never).quads ?? 0;
    expect([week('2026-12-07'), week('2026-12-14')]).toEqual([2, 2]);

    const setId = b.logged[1]?.set.id as string;
    t.repos.workouts.removeSet(setId);
    expect(week('2026-12-14')).toBe(1);
    expectMatchesRebuild(t);
    t.repos.workouts.restoreSet(setId);
    expect(week('2026-12-14')).toBe(2);

    t.repos.workouts.remove(a.workout.id);
    expect(week('2026-12-07')).toBe(0);
    // With the first session gone, the second is now the baseline: no records left.
    expect(t.repos.progress.exercise(SQUAT).records).toEqual([]);
    expectMatchesRebuild(t);
    t.repos.workouts.restore(a.workout.id);
    expect(week('2026-12-07')).toBe(2);
    expect(t.repos.progress.exercise(SQUAT).records.length).toBeGreaterThan(0);

    t.repos.workouts.updateSet(setId, { setType: 'warmup' });
    expect(week('2026-12-14')).toBe(1);
    t.repos.workouts.removeExercise(b.logged[0]?.item.id as string);
    expect(week('2026-12-14')).toBe(0);
    expectMatchesRebuild(t);
  });

  it('re-keys weeks when the week start changes', () => {
    const t = createOnboardedRepos();
    session(t, '2026-12-13T17:00:00Z', [{ ex: SQUAT, sets: [w(100, 5)] }]); // a Sunday
    expect(t.repos.progress.week('2026-12-07' as never)).toMatchObject({ quads: 1 });
    t.repos.settings.update({ weekStartsOn: 7 });
    expect(t.repos.progress.week('2026-12-07' as never)).toEqual({});
    expect(t.repos.progress.week('2026-12-13' as never)).toMatchObject({ quads: 1 });
    expectMatchesRebuild(t);
  });

  it('moves a late-night workout to the right day when the day boundary changes', () => {
    const t = createOnboardedRepos();
    // 02:30 Stockholm on Monday 14 Dec: with the 04:00 boundary it belongs to Sunday 13 Dec.
    session(t, '2026-12-14T01:30:00Z', [{ ex: SQUAT, sets: [w(100, 5)] }]);
    expect(t.repos.progress.exercise(SQUAT).sessions[0]?.dayKey).toBe('2026-12-13');
    expect(t.repos.progress.week('2026-12-07' as never)).toMatchObject({ quads: 1 });
    t.repos.actions.changeDayBoundary(0);
    expect(t.repos.workouts.history()[0]?.dayKey).toBe('2026-12-14');
    expect(t.repos.progress.exercise(SQUAT).sessions[0]?.dayKey).toBe('2026-12-14');
    expect(t.repos.progress.week('2026-12-14' as never)).toMatchObject({ quads: 1 });
    expectMatchesRebuild(t);
  });

  it('recounts when your own exercise changes its muscles', () => {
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
    session(t, '2026-12-14T17:00:00Z', [{ ex: ex.id, sets: [w(30, 10), w(30, 10)] }]);
    expect(t.repos.progress.week('2026-12-14' as never)).toEqual({ front_delts: 2 });
    t.repos.exercises.updateCustom(ex.id, {
      name: 'Landmine press',
      equipment: 'barbell',
      pattern: 'push_v',
      loadType: 'external',
      region: 'upper',
      primary: ['chest'],
      secondary: ['triceps'],
    });
    expect(t.repos.progress.week('2026-12-14' as never)).toEqual({ chest: 2, triceps: 1 });
    expectMatchesRebuild(t);
  });
});

describe('advice for the next session', () => {
  it('suggests more weight once every set reached the top of the range, and explains a hold', () => {
    const t = createOnboardedRepos();
    session(t, '2026-12-01T17:00:00Z', [{ ex: BENCH, sets: [w(80, 12), w(80, 12), w(80, 12)] }]);
    t.clock.set(Date.parse('2026-12-04T17:00:00Z'));
    const now = t.repos.workouts.start();
    const item = t.repos.workouts.addExercise(now.id, BENCH);
    expect(t.repos.progress.advice(item.id).progression).toMatchObject({
      kind: 'increase',
      fromKg: 80,
      toKg: 82.5,
      stepKg: 2.5,
      repMin: 8,
      repMax: 12,
      defaultRange: true,
    });
    // A lower-body lift uses the lower step; the setting changes it.
    t.repos.settings.update({ progressionUpperKg: 1.25 });
    expect(t.repos.progress.advice(item.id).progression).toMatchObject({ toKg: 81.25 });
    // An exercise never done before has no suggestion yet.
    const squat = t.repos.workouts.addExercise(now.id, SQUAT);
    expect(t.repos.progress.advice(squat.id)).toEqual({ progression: null, stall: null });
  });

  it('flags a stall after ≥ 3 sessions and ≥ 3 weeks without a better e1RM', () => {
    const t = createOnboardedRepos();
    const start = Date.parse('2026-11-02T17:00:00Z');
    const reps = [6, 5, 5, 5, 5]; // best on day 0, then flat for 4 weeks
    reps.forEach((r, i) => {
      t.clock.set(start + i * 7 * DAY);
      session(t, new Date(start + i * 7 * DAY).toISOString(), [{ ex: SQUAT, sets: [w(120, r)] }]);
    });
    const p = t.repos.progress.exercise(SQUAT);
    expect(p.stall).toMatchObject({
      bestDay: '2026-11-02',
      sessionsSince: 4,
      daysSince: 28,
      suggestion: 'deload',
      deloadKg: 105, // 120 × 0.9 = 108, down to the 5 kg lower-body step
      stepKg: 5,
    });
    // In the next workout, the card sees the same stall (judged on earlier sessions only).
    t.clock.set(start + 5 * 7 * DAY);
    const next = t.repos.workouts.start();
    const item = t.repos.workouts.addExercise(next.id, SQUAT);
    expect(t.repos.progress.advice(item.id).stall).toMatchObject({ suggestion: 'deload' });
  });
});

describe('cache rebuild', () => {
  it('rebuilds stale caches once (first launch after the upgrade), then does nothing', () => {
    const t = createOnboardedRepos();
    session(t, '2026-12-01T17:00:00Z', [{ ex: BENCH, sets: [w(80, 8)] }]);
    session(t, '2026-12-04T17:00:00Z', [{ ex: BENCH, sets: [w(85, 8)] }]);
    const before = snapshot(t);
    // As if the data came from Phase 2A: sets exist, caches do not.
    t.sqlite.exec(
      'delete from exercise_session_stat; delete from personal_record; delete from muscle_week_volume; delete from derived_state;',
    );
    expect(t.repos.progress.ensureDerived()).toBe(true);
    expect(snapshot(t)).toEqual(before);
    expect(t.repos.progress.ensureDerived()).toBe(false);
  });

  it('announces the derived tables on every write that changes sets', () => {
    const t = createOnboardedRepos();
    session(t, '2026-12-01T17:00:00Z', [{ ex: BENCH, sets: [w(80, 8)] }]);
    expect(t.emitted.at(-2)).toEqual(
      expect.arrayContaining([
        'set_entry',
        'exercise_session_stat',
        'personal_record',
        'muscle_week_volume',
      ]),
    );
  });
});
