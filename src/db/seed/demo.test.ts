import { createTestDatabase } from '../../../test/db';
import { stockholm } from '../../../test/timezones';
import { createChangeBus } from '../bus';
import { createRepos } from '../repositories';
import { fixedClock } from '@/domain/time/clock';
import { suggestProgression } from '@/domain/training/progression';
import { seedDemoData } from './demo';
import { seededExerciseId } from './exerciseCatalog';

const NOW = Date.parse('2026-12-20T11:00:00Z');

function seeded(seed?: number) {
  const { db, sqlite } = createTestDatabase();
  const summary = seedDemoData(db, {
    nowMs: NOW,
    offsetAt: stockholm,
    timeZone: 'Europe/Stockholm',
    seed,
  });
  const repos = createRepos({
    db,
    clock: fixedClock(NOW, 60),
    newId: () => 'x',
    bus: createChangeBus(),
  });
  return { summary, repos, sqlite };
}

describe('seedDemoData', () => {
  it('creates 90 days of history ending today', () => {
    const { summary, repos } = seeded();
    expect(summary.firstDay).toBe('2026-09-21');
    expect(summary.lastDay).toBe('2026-12-19');
    expect(summary.weighIns).toBeGreaterThan(65); // ~14% of days skipped
    expect(summary.weighIns).toBeLessThan(90);
    // 4 sessions a week for ~13 weeks, a few skipped.
    expect(summary.workouts).toBeGreaterThan(42);
    expect(summary.workouts).toBeLessThanOrEqual(52);
    expect(repos.profile.get()).toMatchObject({ goal: 'lose_fat', birthYear: 1992 });
  });

  it('is deterministic for a given seed', () => {
    const a = seeded();
    const b = seeded();
    const rows = (s: typeof a.sqlite) =>
      s.prepare('select id, weight_kg, day_key from weight_entry order by measured_at').all();
    expect(rows(a.sqlite)).toEqual(rows(b.sqlite));
    expect(rows(seeded(1).sqlite)).not.toEqual(rows(a.sqlite));
  });

  it('produces plausible, slowly falling weights across a DST change', () => {
    const { sqlite } = seeded();
    const w = sqlite
      .prepare('select weight_kg w, tz_offset_min o from weight_entry order by measured_at')
      .all() as {
      w: number;
      o: number;
    }[];
    const first = w.slice(0, 7).reduce((s, x) => s + x.w, 0) / 7;
    const last = w.slice(-7).reduce((s, x) => s + x.w, 0) / 7;
    expect(first - last).toBeGreaterThan(3);
    expect(first - last).toBeLessThan(6.5);
    for (const x of w) {
      expect(x.w).toBeGreaterThan(75);
      expect(x.w).toBeLessThan(90);
    }
    // History spans the 2026-10-25 change from summer (+120) to winter (+60) time.
    expect(new Set(w.map((x) => x.o))).toEqual(new Set([120, 60]));
  });

  it('recalculates targets as weight drops', () => {
    const { summary, repos } = seeded();
    expect(summary.targets).toBeGreaterThan(1);
    const history = repos.targets.history();
    expect(history[0]!.kcal).toBeLessThan(history[history.length - 1]!.kcal);
  });
});

describe('demo training', () => {
  const BENCH = seededExerciseId('barbell_bench_press');
  const SQUAT = seededExerciseId('back_squat');

  it('runs an upper/lower routine split, every workout finished and with body weight', () => {
    const { repos } = seeded();
    expect(repos.routines.list().map((r) => r.name)).toEqual(['Upper body', 'Lower body']);
    const history = repos.workouts.history();
    expect(history.length).toBeGreaterThan(42);
    for (const w of history) {
      expect(['Upper body', 'Lower body']).toContain(w.title);
      expect(w.setCount).toBeGreaterThanOrEqual(18);
      expect(repos.workouts.get(w.id)?.bodyweightKg).toBeGreaterThan(75);
    }
    expect(repos.workouts.active()).toBeNull();
  });

  it('follows the double-progression rule the app suggests', () => {
    const { repos } = seeded();
    const items = repos.routines.items(repos.routines.list()[0]?.id ?? '');
    const bench = items.find((i) => i.exerciseId === BENCH);
    const exercise = repos.exercises.get(BENCH);
    if (!bench || !exercise) throw new Error('bench missing');
    const sessions = [...repos.workouts.history()]
      .reverse()
      .flatMap(
        (w) => repos.workouts.detail(w.id)?.exercises.filter((e) => e.exerciseId === BENCH) ?? [],
      );
    expect(sessions.length).toBeGreaterThan(20);
    let increases = 0;
    for (let i = 1; i < sessions.length; i++) {
      const prev = sessions[i - 1]?.sets ?? [];
      const next = suggestProgression({
        exercise,
        repMin: bench.repMin,
        repMax: bench.repMax,
        targetSets: bench.targetSets,
        last: prev,
        increments: { upperKg: 2.5, lowerKg: 5 },
      });
      const top = Math.max(...(sessions[i]?.sets ?? []).map((s) => s.loadKg ?? 0));
      const prevTop = Math.max(...prev.map((s) => s.loadKg ?? 0));
      if (next?.kind === 'increase') {
        expect(top).toBe(next.toKg);
        increases++;
      } else expect(top).toBe(prevTop);
    }
    expect(increases).toBeGreaterThanOrEqual(2);
  });

  it('ends with a bench-press stall (deload suggested) after a squat deload that worked', () => {
    const { repos } = seeded();
    const bench = repos.progress.exercise(BENCH);
    expect(bench.stall).toMatchObject({ suggestion: 'deload' });
    expect(bench.stall?.daysSince).toBeGreaterThanOrEqual(21);
    expect(bench.records.length).toBeGreaterThan(3);

    const squat = repos.progress.exercise(SQUAT);
    expect(squat.stall).toBeNull();
    const best = squat.bests.e1rm?.kg ?? 0;
    const deloadIndex = squat.sessions.findIndex(
      (s, i) => i > 0 && (s.bestE1rmKg ?? 0) <= best * 0.85,
    );
    expect(deloadIndex).toBeGreaterThan(5);
    // New records after the deload week.
    const after = squat.sessions[deloadIndex]?.startedAt ?? 0;
    expect(squat.records.some((r) => r.achievedAt > after && r.kind === 'e1rm')).toBe(true);
    // Warm-ups (up to 60 % of the working weight) never set the best.
    expect(squat.bests.load?.kg).toBeGreaterThanOrEqual(100);
  });

  it('fills weekly volume for every week, with muscles in and out of the 10–20 range', () => {
    const { repos } = seeded();
    const range = repos.progress.weekRange();
    expect(range).toEqual({ current: '2026-12-14', first: '2026-09-21' });
    const weeks = repos.progress.weeks(['2026-11-30', '2026-12-07'] as never);
    for (const sets of weeks.values()) {
      expect(sets.quads).toBeGreaterThanOrEqual(10);
      expect(sets.chest).toBeLessThan(10);
    }
  });

  it('is the same every time (records and caches included)', () => {
    const rows = (s: ReturnType<typeof seeded>['sqlite']) => ({
      sets: s.prepare('select id, load_kg, reps from set_entry order by id').all(),
      prs: s.prepare('select * from personal_record order by id').all(),
      volume: s.prepare('select * from muscle_week_volume order by week_key, muscle').all(),
    });
    expect(rows(seeded().sqlite)).toEqual(rows(seeded().sqlite));
  });
});
