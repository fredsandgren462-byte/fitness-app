import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import en from '@/i18n/locales/en/exercises.json';
import sv from '@/i18n/locales/sv/exercises.json';
import { createOnboardedRepos, createTestRepos, MIGRATIONS_DIR } from '../../../test/db';
import * as schema from '../schema';
import { EXERCISE_CATALOG, seededExerciseId } from '../seed/exerciseCatalog';
import { exportFileSchema } from './export';
import { ActiveWorkoutExistsError, InvalidSetError } from './workouts';
import { NotCustomExerciseError } from './exercises';

const BENCH = seededExerciseId('barbell_bench_press');
const SQUAT = seededExerciseId('back_squat');
const CURL = seededExerciseId('dumbbell_curl');
const PLANK = seededExerciseId('plank');
const PULL_UP = seededExerciseId('pull_up');
const MIN = 60_000;

describe('exercise library', () => {
  it('seeds every catalog exercise once, with muscles, and is idempotent', () => {
    const { repos } = createTestRepos();
    const all = repos.exercises.list();
    expect(all).toHaveLength(EXERCISE_CATALOG.length);
    expect(EXERCISE_CATALOG.length).toBeGreaterThanOrEqual(100);
    expect(repos.exercises.syncCatalog()).toBe(0);
    expect(repos.exercises.list()).toHaveLength(EXERCISE_CATALOG.length);
    const bench = repos.exercises.get(BENCH);
    expect(bench).toMatchObject({
      seedKey: 'barbell_bench_press',
      isCustom: false,
      loadType: 'external',
    });
    expect(bench?.muscles).toEqual(
      expect.arrayContaining([
        { muscle: 'chest', role: 'primary' },
        { muscle: 'triceps', role: 'secondary' },
      ]),
    );
  });

  it('has a name for every exercise in every language, and no extra names', () => {
    const keys = EXERCISE_CATALOG.map((e) => e.key).sort();
    expect(Object.keys(en).sort()).toEqual(keys);
    expect(Object.keys(sv).sort()).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('creates, edits, deletes and restores your own exercises; library ones are read-only', () => {
    const { repos } = createTestRepos();
    const ex = repos.exercises.createCustom({
      name: '  Landmine press ',
      equipment: 'barbell',
      pattern: 'push_v',
      loadType: 'external',
      region: 'upper',
      primary: ['front_delts'],
      secondary: ['triceps', 'front_delts'],
    });
    expect(ex).toMatchObject({ name: 'Landmine press', isCustom: true, seedKey: null });
    expect(ex.muscles).toEqual([
      { muscle: 'front_delts', role: 'primary' },
      { muscle: 'triceps', role: 'secondary' },
    ]);
    const edited = repos.exercises.updateCustom(ex.id, {
      ...ex,
      name: 'Landmine press (1 arm)',
      primary: ['chest'],
      secondary: [],
    });
    expect(edited.muscles).toEqual([{ muscle: 'chest', role: 'primary' }]);
    repos.exercises.remove(ex.id);
    expect(repos.exercises.list().some((e) => e.id === ex.id)).toBe(false);
    expect(repos.exercises.get(ex.id)?.deleted).toBe(true); // history can still name it
    repos.exercises.restore(ex.id);
    expect(repos.exercises.list().some((e) => e.id === ex.id)).toBe(true);
    expect(() => repos.exercises.remove(BENCH)).toThrow(NotCustomExerciseError);
    expect(() =>
      repos.exercises.createCustom({ ...ex, name: '   ', primary: [], secondary: [] }),
    ).toThrow();
  });
});

describe('migration 0001 on existing data', () => {
  it('upgrades a Phase 1 database without losing anything', () => {
    // Database as Phase 1 left it: only migration 0000 applied, with data.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
    fs.cpSync(MIGRATIONS_DIR, dir, { recursive: true });
    const journalPath = path.join(dir, 'meta', '_journal.json');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as { entries: unknown[] };
    fs.writeFileSync(
      journalPath,
      JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }),
    );
    const sqlite = new Database(':memory:');
    const db = drizzle({ client: sqlite, schema });
    migrate(db, { migrationsFolder: dir });
    sqlite
      .prepare(
        `insert into settings (id, locale, theme, day_boundary_min, week_starts_on, protein_g_per_kg, fat_pct, allow_below_bmr, created_at, updated_at)
         values ('s1', 'sv', 'dark', 300, 1, 2.0, 30, 0, 1, 1)`,
      )
      .run();
    sqlite
      .prepare(
        `insert into weight_entry (id, measured_at, tz_offset_min, day_key, weight_kg, created_at, updated_at) values ('w1', 5, 60, '2026-12-20', 82.5, 1, 1)`,
      )
      .run();

    migrate(db, { migrationsFolder: MIGRATIONS_DIR });

    expect(sqlite.prepare('select * from settings').get()).toMatchObject({
      id: 's1',
      locale: 'sv',
      theme: 'dark',
      day_boundary_min: 300,
      protein_g_per_kg: 2,
      effort_scale: 'rir',
      bar_kg: 20,
      plates_kg: '[25,20,15,10,5,2.5,1.25]',
      rest_compound_s: 120,
      rest_isolation_s: 90,
    });
    expect(sqlite.prepare('select weight_kg from weight_entry').get()).toEqual({ weight_kg: 82.5 });
    expect(
      sqlite.prepare("select count(*) as n from sqlite_master where name = 'set_entry'").get(),
    ).toEqual({ n: 1 });
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('training settings', () => {
  it('stores bar, plates (sorted, unique) and rest defaults', () => {
    const { repos } = createTestRepos();
    expect(repos.settings.get()).toMatchObject({
      effortScale: 'rir',
      barKg: 20,
      restCompoundS: 120,
    });
    const s = repos.settings.update({
      platesKg: [1.25, 20, 20, 25],
      barKg: 15,
      effortScale: 'rpe',
    });
    expect(s.platesKg).toEqual([25, 20, 1.25]);
    expect(repos.settings.get()).toMatchObject({
      platesKg: [25, 20, 1.25],
      barKg: 15,
      effortScale: 'rpe',
    });
    expect(() => repos.settings.update({ restCompoundS: 5000 })).toThrow();
  });
});

describe('routines', () => {
  it('creates a routine with sensible per-exercise defaults', () => {
    const { repos } = createTestRepos();
    const r = repos.routines.create(' Push A ');
    expect(r.name).toBe('Push A');
    const bench = repos.routines.addExercise(r.id, BENCH);
    const plank = repos.routines.addExercise(r.id, PLANK);
    expect(bench).toMatchObject({ targetSets: 3, repMin: 8, repMax: 12, restS: null, position: 0 });
    expect(plank).toMatchObject({ repMin: null, repMax: null, position: 1 }); // timed: no reps
    expect(repos.routines.list()).toEqual([
      expect.objectContaining({ id: r.id, exerciseCount: 2 }),
    ]);
  });

  it('keeps the rep range valid when one end passes the other', () => {
    const { repos } = createTestRepos();
    const r = repos.routines.create('Legs');
    const item = repos.routines.addExercise(r.id, SQUAT);
    expect(repos.routines.updateItem(item.id, { repMin: 15 })).toMatchObject({
      repMin: 15,
      repMax: 15,
    });
    expect(repos.routines.updateItem(item.id, { repMax: 5 })).toMatchObject({
      repMin: 5,
      repMax: 5,
    });
    expect(() => repos.routines.updateItem(item.id, { targetSets: 0 })).toThrow();
  });

  it('reorders, supersets, removes and restores exercises', () => {
    const { repos } = createTestRepos();
    const r = repos.routines.create('Arms');
    const a = repos.routines.addExercise(r.id, CURL);
    const b = repos.routines.addExercise(r.id, seededExerciseId('triceps_pushdown'));
    const c = repos.routines.addExercise(r.id, PLANK);
    repos.routines.moveItem(c.id, -1);
    expect(repos.routines.items(r.id).map((i) => i.id)).toEqual([a.id, c.id, b.id]);
    repos.routines.moveItem(c.id, 1);
    repos.routines.setSupersetWithPrevious(b.id, true);
    const items = repos.routines.items(r.id);
    expect(items[0]?.supersetGroup).not.toBeNull();
    expect(items[0]?.supersetGroup).toBe(items[1]?.supersetGroup);
    expect(items[2]?.supersetGroup).toBeNull();
    repos.routines.removeItem(a.id);
    expect(repos.routines.items(r.id).map((i) => i.id)).toEqual([b.id, c.id]);
    repos.routines.restoreItem(a.id);
    expect(repos.routines.items(r.id).map((i) => i.id)).toEqual([a.id, b.id, c.id]);
    repos.routines.remove(r.id);
    expect(repos.routines.list()).toEqual([]);
    repos.routines.restore(r.id);
    expect(repos.routines.list()).toHaveLength(1);
  });
});

describe('workouts', () => {
  function pushDay() {
    const t = createOnboardedRepos();
    const r = t.repos.routines.create('Push');
    const bench = t.repos.routines.addExercise(r.id, BENCH);
    t.repos.routines.updateItem(bench.id, { targetSets: 4, repMin: 6, repMax: 8 });
    const curl = t.repos.routines.addExercise(r.id, CURL);
    const pushdown = t.repos.routines.addExercise(r.id, seededExerciseId('triceps_pushdown'));
    t.repos.routines.setSupersetWithPrevious(pushdown.id, true);
    t.repos.routines.updateItem(curl.id, { restS: 60 });
    return { ...t, routine: r };
  }

  it('starts from a routine: copies exercises, targets, supersets; snapshots body weight', () => {
    const { repos, routine } = pushDay();
    const w = repos.workouts.start({ routineId: routine.id });
    expect(w).toMatchObject({
      routineId: routine.id,
      title: 'Push',
      endedAt: null,
      bodyweightKg: 86,
      rest: null,
    });
    const d = repos.workouts.detail(w.id);
    expect(d?.exercises.map((e) => [e.exerciseId, e.targetSets, e.repMin, e.repMax])).toEqual([
      [BENCH, 4, 6, 8],
      [CURL, 3, 8, 12],
      [seededExerciseId('triceps_pushdown'), 3, 8, 12],
    ]);
    expect(d?.exercises[1]?.supersetGroup).toBe(d?.exercises[2]?.supersetGroup);
    expect(repos.workouts.active()?.id).toBe(w.id);
    expect(() => repos.workouts.start()).toThrow(ActiveWorkoutExistsError);
  });

  it('logging a set starts the right rest timer and replaces a running one', () => {
    const { repos, routine, clock } = pushDay();
    const w = repos.workouts.start({ routineId: routine.id });
    const [bench, curl, pushdown] = repos.workouts.detail(w.id)?.exercises ?? [];
    const now = clock.now();

    expect(repos.workouts.logSet(bench!.id, { loadKg: 80, reps: 8 }).rest).toEqual({
      startedAtMs: now,
      durationS: 120,
    });
    // Curl is first in a superset with pushdowns: go straight to the next exercise, no rest.
    clock.set(now + MIN);
    expect(repos.workouts.logSet(curl!.id, { loadKg: 14, reps: 10 }).rest).toBeNull();
    expect(repos.workouts.get(w.id)?.rest).toBeNull();
    // Last exercise of the superset: rest starts, with the pushdown's own default (isolation, 90 s).
    // The curl's 60 s override does not apply: the curl was not the last in the superset.
    clock.set(now + 2 * MIN);
    expect(repos.workouts.logSet(pushdown!.id, { loadKg: 25, reps: 12 }).rest).toEqual({
      startedAtMs: now + 2 * MIN,
      durationS: 90,
    });
    expect(repos.workouts.get(w.id)?.rest).toEqual({ startedAtMs: now + 2 * MIN, durationS: 90 });
  });

  it('uses a per-exercise rest override', () => {
    const t = createOnboardedRepos();
    const r = t.repos.routines.create('Arms');
    const item = t.repos.routines.addExercise(r.id, CURL);
    t.repos.routines.updateItem(item.id, { restS: 45 });
    const w = t.repos.workouts.start({ routineId: r.id });
    const curl = t.repos.workouts.detail(w.id)?.exercises[0];
    expect(t.repos.workouts.logSet(curl!.id, { loadKg: 12, reps: 12 }).rest?.durationS).toBe(45);
  });

  it('validates sets for the exercise type and drops fields it does not use', () => {
    const { repos } = createOnboardedRepos();
    const w = repos.workouts.start();
    const bench = repos.workouts.addExercise(w.id, BENCH);
    const plank = repos.workouts.addExercise(w.id, PLANK);
    const pull = repos.workouts.addExercise(w.id, PULL_UP);
    expect(() => repos.workouts.logSet(bench.id, { reps: 8 })).toThrow(InvalidSetError);
    expect(() => repos.workouts.logSet(bench.id, { loadKg: 80, reps: 0 })).toThrow();
    expect(() => repos.workouts.logSet(bench.id, { loadKg: 2000, reps: 5 })).toThrow();
    const timed = repos.workouts.logSet(plank.id, { durationS: 60, reps: 99, loadKg: 10 }).set;
    expect(timed).toMatchObject({ durationS: 60, reps: null, loadKg: null });
    expect(repos.workouts.logSet(pull.id, { loadKg: 0, reps: 8 }).set).toMatchObject({
      loadKg: 0,
      reps: 8,
    });
  });

  it('finds last session across freestyle and routine workouts, ignoring deleted and later ones', () => {
    const { repos, clock } = createOnboardedRepos();
    const t0 = clock.now();
    // 1) Freestyle bench.
    const w1 = repos.workouts.start();
    const b1 = repos.workouts.addExercise(w1.id, BENCH);
    repos.workouts.logSet(b1.id, { setType: 'warmup', loadKg: 40, reps: 10 });
    repos.workouts.logSet(b1.id, { loadKg: 80, reps: 8 });
    repos.workouts.logSet(b1.id, { loadKg: 80, reps: 7 });
    repos.workouts.finish(w1.id);
    // 2) Routine workout two days later.
    clock.set(t0 + 2 * 24 * 60 * MIN);
    const r = repos.routines.create('Push');
    repos.routines.addExercise(r.id, BENCH);
    const w2 = repos.workouts.start({ routineId: r.id });
    const b2 = repos.workouts.detail(w2.id)?.exercises[0];
    const prev = repos.workouts.previousSession(BENCH, {
      workoutId: w2.id,
      startedAt: w2.startedAt,
    });
    expect(prev?.workoutId).toBe(w1.id);
    expect(prev?.sets.map((s) => [s.setType, s.loadKg, s.reps])).toEqual([
      ['warmup', 40, 10],
      ['working', 80, 8],
      ['working', 80, 7],
    ]);
    repos.workouts.logSet(b2!.id, { loadKg: 82.5, reps: 8 });
    repos.workouts.finish(w2.id);
    // 3) A third workout sees the routine one (the most recent).
    clock.set(t0 + 4 * 24 * 60 * MIN);
    const w3 = repos.workouts.start();
    expect(
      repos.workouts.previousSession(BENCH, { workoutId: w3.id, startedAt: w3.startedAt })
        ?.workoutId,
    ).toBe(w2.id);
    // Deleting the routine workout falls back to the freestyle one.
    repos.workouts.remove(w2.id);
    expect(
      repos.workouts.previousSession(BENCH, { workoutId: w3.id, startedAt: w3.startedAt })
        ?.workoutId,
    ).toBe(w1.id);
    // Editing the first workout never "sees" later sessions.
    expect(
      repos.workouts.previousSession(BENCH, { workoutId: w1.id, startedAt: w1.startedAt }),
    ).toBeNull();
    expect(
      repos.workouts.previousSession(SQUAT, { workoutId: w3.id, startedAt: w3.startedAt }),
    ).toBeNull();
  });

  it('finishing ends the workout; an empty one is discarded; both can be undone', () => {
    const { repos, clock } = createOnboardedRepos();
    const empty = repos.workouts.start();
    expect(repos.workouts.finish(empty.id)).toEqual({ discarded: true });
    expect(repos.workouts.active()).toBeNull();
    repos.workouts.reopen(empty.id);
    expect(repos.workouts.active()?.id).toBe(empty.id);

    const ex = repos.workouts.addExercise(empty.id, SQUAT);
    repos.workouts.logSet(ex.id, { loadKg: 100, reps: 5 });
    clock.set(clock.now() + 45 * MIN);
    expect(repos.workouts.finish(empty.id)).toEqual({ discarded: false });
    const done = repos.workouts.get(empty.id);
    expect(done?.endedAt).toBe(clock.now());
    expect(done?.rest).toBeNull();
    expect(repos.workouts.history()).toEqual([
      expect.objectContaining({ id: empty.id, exerciseCount: 1, setCount: 1 }),
    ]);
    repos.workouts.reopen(empty.id);
    expect(repos.workouts.history()).toEqual([]);
  });

  it('edits, deletes and restores sets and exercises', () => {
    const { repos } = createOnboardedRepos();
    const w = repos.workouts.start();
    const a = repos.workouts.addExercise(w.id, BENCH);
    const b = repos.workouts.addExercise(w.id, SQUAT);
    const s1 = repos.workouts.logSet(a.id, { loadKg: 80, reps: 8 }).set;
    const s2 = repos.workouts.logSet(a.id, { loadKg: 80, reps: 8 }).set;
    expect(repos.workouts.updateSet(s2.id, { reps: 6, rir: 1 })).toMatchObject({
      loadKg: 80,
      reps: 6,
      rir: 1,
    });
    expect(() => repos.workouts.updateSet(s2.id, { loadKg: null })).toThrow(InvalidSetError);
    repos.workouts.removeSet(s1.id);
    expect(repos.workouts.detail(w.id)?.exercises[0]?.sets.map((s) => s.id)).toEqual([s2.id]);
    repos.workouts.restoreSet(s1.id);
    expect(repos.workouts.detail(w.id)?.exercises[0]?.sets.map((s) => s.id)).toEqual([
      s1.id,
      s2.id,
    ]);
    repos.workouts.moveExercise(b.id, -1);
    expect(repos.workouts.detail(w.id)?.exercises.map((e) => e.id)).toEqual([b.id, a.id]);
    repos.workouts.removeExercise(a.id);
    expect(repos.workouts.detail(w.id)?.exercises.map((e) => e.id)).toEqual([b.id]);
    repos.workouts.restoreExercise(a.id);
    expect(repos.workouts.detail(w.id)?.exercises).toHaveLength(2);
  });

  it('adjusts and clears the rest timer, never below what has passed', () => {
    const { repos, clock } = createOnboardedRepos();
    const w = repos.workouts.start();
    const ex = repos.workouts.addExercise(w.id, SQUAT);
    const t = clock.now();
    repos.workouts.logSet(ex.id, { loadKg: 100, reps: 5 });
    expect(repos.workouts.adjustRest(w.id, 15)).toEqual({ startedAtMs: t, durationS: 135 });
    clock.set(t + 60_000);
    expect(repos.workouts.adjustRest(w.id, -300)).toEqual({ startedAtMs: t, durationS: 60 });
    repos.workouts.clearRest(w.id);
    expect(repos.workouts.get(w.id)?.rest).toBeNull();
    expect(repos.workouts.adjustRest(w.id, 15)).toBeNull();
  });

  it('dates a workout by the day boundary (02:00 counts as the day before)', () => {
    const { repos } = createOnboardedRepos({ nowIso: '2026-12-21T01:00:00Z', offsetMin: 60 }); // 02:00 local
    expect(repos.workouts.start().dayKey).toBe('2026-12-20');
  });

  it('sets in a finished workout can be added without starting a timer', () => {
    const { repos } = createOnboardedRepos();
    const w = repos.workouts.start();
    const ex = repos.workouts.addExercise(w.id, SQUAT);
    repos.workouts.logSet(ex.id, { loadKg: 100, reps: 5 });
    repos.workouts.finish(w.id);
    expect(repos.workouts.logSet(ex.id, { loadKg: 100, reps: 5 }).rest).toBeNull();
    expect(repos.workouts.get(w.id)?.rest).toBeNull();
  });
});

describe('export', () => {
  it('writes every table as readable JSON and leaves deleted rows out', () => {
    const { repos } = createOnboardedRepos();
    const w = repos.workouts.start();
    const ex = repos.workouts.addExercise(w.id, BENCH);
    const kept = repos.workouts.logSet(ex.id, { loadKg: 80, reps: 8 }).set;
    const gone = repos.workouts.logSet(ex.id, { loadKg: 80, reps: 8 }).set;
    repos.workouts.removeSet(gone.id);
    repos.workouts.finish(w.id);

    const file = repos.exportAll('0.2.0');
    expect(exportFileSchema.safeParse(JSON.parse(JSON.stringify(file))).success).toBe(true);
    expect(file).toMatchObject({ format: 'fitness-app-export', version: 1, appVersion: '0.2.0' });
    expect(file.tables.set_entry?.map((s) => s.id)).toEqual([kept.id]);
    expect(file.tables.set_entry?.[0]).not.toHaveProperty('deletedAt');
    expect(file.tables.profile?.[0]?.dietTags).toEqual([]);
    expect(file.tables.settings?.[0]?.platesKg).toEqual([25, 20, 15, 10, 5, 2.5, 1.25]);
    expect(file.tables.target?.[0]?.explanation).toMatchObject({ reasons: expect.any(Array) });
    expect(file.tables.exercise?.length).toBe(EXERCISE_CATALOG.length);
    expect(Object.keys(file.tables)).toEqual([
      'profile',
      'settings',
      'target',
      'weight_entry',
      'exercise',
      'exercise_muscle',
      'routine',
      'routine_exercise',
      'workout',
      'workout_exercise',
      'set_entry',
    ]);
  });
});
