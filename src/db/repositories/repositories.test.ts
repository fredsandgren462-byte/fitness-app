import { createTestRepos } from '../../../test/db';
import type { Profile } from '@/domain/profile/types';
import { createChangeBus, TABLES } from '../bus';
import { InvalidAgeError, MissingDataError } from './actions';

const profile: Profile = {
  sex: 'male',
  birthYear: 1996,
  heightCm: 180,
  activityLevel: 'moderate',
  goal: 'recomp',
  ratePctPerWeek: 0,
  experience: 'intermediate',
  dietTags: ['lactose_free'],
};

describe('migrations', () => {
  it('create every table exactly once', () => {
    const { sqlite } = createTestRepos();
    const tables = sqlite
      .prepare(
        "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '__drizzle%' order by name",
      )
      .all() as { name: string }[];
    // derived_state is bookkeeping for the caches, not a table anyone subscribes to.
    expect(tables.map((t) => t.name)).toEqual([...TABLES, 'derived_state'].sort());
  });
});

describe('settings', () => {
  it('returns defaults without writing, then persists updates', () => {
    const { repos, sqlite } = createTestRepos();
    expect(repos.settings.get()).toMatchObject({
      theme: 'system',
      dayBoundaryMin: 240,
      weekStartsOn: 1,
      locale: null,
    });
    expect(sqlite.prepare('select count(*) c from settings').get()).toEqual({ c: 0 });
    repos.settings.update({ theme: 'dark', locale: 'sv' });
    expect(repos.settings.get()).toMatchObject({ theme: 'dark', locale: 'sv' });
    expect(sqlite.prepare('select count(*) c from settings').get()).toEqual({ c: 1 });
  });
  it('rejects invalid values', () => {
    const { repos } = createTestRepos();
    expect(() => repos.settings.update({ dayBoundaryMin: 2000 })).toThrow();
    expect(() => repos.settings.update({ fatPct: 5 })).toThrow();
  });
  it('today() applies the day boundary', () => {
    // 02:30 local Stockholm (01:30Z, +60) on the 21st → still the 20th with a 04:00 boundary
    const { repos } = createTestRepos({ nowIso: '2026-12-21T01:30:00Z' });
    expect(repos.settings.today()).toBe('2026-12-20');
    repos.settings.update({ dayBoundaryMin: 0 });
    expect(repos.settings.today()).toBe('2026-12-21');
  });
});

describe('onboarding', () => {
  it('saves profile, weight, goal protein default and the first target in one go', () => {
    const { repos, emitted } = createTestRepos();
    const { target } = repos.actions.completeOnboarding({
      profile,
      weightKg: 80,
      timeZone: 'Europe/Stockholm',
    });

    expect(repos.profile.get()).toMatchObject({ ...profile, timeZone: 'Europe/Stockholm' });
    expect(repos.weights.latest()).toMatchObject({
      weightKg: 80,
      dayKey: '2026-12-20',
      tzOffsetMin: 60,
    });
    expect(repos.settings.get().proteinGPerKg).toBe(2.0); // recomp default
    // Age 30 (2026 − 1996): BMR 1780, TDEE 2759 → 2760 kcal; protein 2.0 × 80 = 160
    expect(target).toMatchObject({
      kcal: 2760,
      proteinG: 160,
      source: 'formula',
      effectiveDayKey: '2026-12-20',
    });
    expect(target.explanation.reasons).toHaveLength(6);
    expect(repos.targets.currentFor('2026-12-20' as never)).toEqual(target);
    expect(emitted).toEqual([['profile', 'settings', 'weight_entry', 'target']]); // one notification, after commit
  });

  it('is atomic: nothing is saved if any part fails', () => {
    const { repos } = createTestRepos();
    expect(() =>
      repos.actions.completeOnboarding({ profile, weightKg: 5, timeZone: 'Europe/Stockholm' }),
    ).toThrow();
    expect(repos.profile.get()).toBeNull();
    expect(repos.weights.latest()).toBeNull();
  });

  it('rejects ages outside 16–100', () => {
    const { repos } = createTestRepos();
    expect(() =>
      repos.actions.completeOnboarding({
        profile: { ...profile, birthYear: 2015 },
        weightKg: 40,
        timeZone: 'UTC',
      }),
    ).toThrow(InvalidAgeError);
  });
});

describe('recalculateTargets', () => {
  it('needs a profile and a weight', () => {
    const { repos } = createTestRepos();
    expect(() => repos.actions.recalculateTargets()).toThrow(MissingDataError);
  });

  it('writes a new target only when numbers change, and supports undo', () => {
    const { repos, clock } = createTestRepos();
    const { target: first } = repos.actions.completeOnboarding({
      profile,
      weightKg: 80,
      timeZone: 'UTC',
    });

    const same = repos.actions.recalculateTargets();
    expect(same.changed).toBe(false);
    expect(same.next.id).toBe(first.id);

    clock.set(clock.now() + 60_000);
    repos.profile.save({ ...profile, goal: 'lose_fat', ratePctPerWeek: -0.5, timeZone: 'UTC' });
    const r = repos.actions.recalculateTargets();
    expect(r.changed).toBe(true);
    expect(r.previous?.id).toBe(first.id);
    expect(r.next.kcal).toBe(2320);
    expect(repos.targets.currentFor('2026-12-20' as never)?.id).toBe(r.next.id);

    repos.targets.remove(r.next.id); // Undo
    expect(repos.targets.currentFor('2026-12-20' as never)?.id).toBe(first.id);
    repos.targets.restore(r.next.id);
    expect(repos.targets.currentFor('2026-12-20' as never)?.id).toBe(r.next.id);
  });

  it('uses the latest weigh-in', () => {
    const { repos, clock } = createTestRepos();
    repos.actions.completeOnboarding({ profile, weightKg: 80, timeZone: 'UTC' });
    clock.set(clock.now() + 3_600_000);
    repos.weights.add({ weightKg: 90 });
    expect(repos.actions.recalculateTargets().next.proteinG).toBe(180);
  });
});

describe('weights', () => {
  it('stores UTC instant, offset and logical day', () => {
    const { repos } = createTestRepos({ nowIso: '2026-12-21T02:00:00Z' }); // 03:00 local
    const e = repos.weights.add({ weightKg: 81.4, note: 'after travel' });
    expect(e).toMatchObject({
      measuredAt: Date.parse('2026-12-21T02:00:00Z'),
      tzOffsetMin: 60,
      dayKey: '2026-12-20',
    });
  });
  it('soft-deletes and restores', () => {
    const { repos, sqlite } = createTestRepos();
    const e = repos.weights.add({ weightKg: 80 });
    repos.weights.remove(e.id);
    expect(repos.weights.latest()).toBeNull();
    expect(sqlite.prepare('select count(*) c from weight_entry').get()).toEqual({ c: 1 });
    repos.weights.restore(e.id);
    expect(repos.weights.latest()?.id).toBe(e.id);
  });
  it('latest(onOrBefore) respects the day', () => {
    const { repos, clock } = createTestRepos();
    repos.weights.add({ weightKg: 80 });
    clock.set(clock.now() + 86_400_000);
    repos.weights.add({ weightKg: 79 });
    expect(repos.weights.latest()?.weightKg).toBe(79);
    expect(repos.weights.latest('2026-12-20' as never)?.weightKg).toBe(80);
  });
});

describe('change bus', () => {
  it('only notifies subscribers of the changed tables, and unsubscribes', () => {
    const bus = createChangeBus();
    const a = jest.fn();
    const b = jest.fn();
    const unsubA = bus.subscribe(['target'], a);
    bus.subscribe(['profile', 'target'], b);
    bus.emit(['target', 'profile']);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1); // once per emit, even when two tables match
    unsubA();
    bus.emit(['target']);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);
  });
});

describe('changeDayBoundary', () => {
  it('moves late-night entries to the right day and back', () => {
    // 02:30 local on the 21st (Stockholm, +60)
    const { repos } = createTestRepos({ nowIso: '2026-12-21T01:30:00Z' });
    const e = repos.weights.add({ weightKg: 80 });
    expect(e.dayKey).toBe('2026-12-20'); // before the 04:00 boundary
    expect(repos.actions.changeDayBoundary(0)).toEqual({ updated: 1 });
    expect(repos.weights.latest()?.dayKey).toBe('2026-12-21');
    expect(repos.settings.get().dayBoundaryMin).toBe(0);
    expect(repos.actions.changeDayBoundary(0)).toEqual({ updated: 0 });
    repos.actions.changeDayBoundary(240);
    expect(repos.weights.latest()?.dayKey).toBe('2026-12-20');
  });
  it('rejects invalid boundaries without changing anything', () => {
    const { repos } = createTestRepos();
    repos.weights.add({ weightKg: 80 });
    expect(() => repos.actions.changeDayBoundary(1440)).toThrow();
    expect(repos.settings.get().dayBoundaryMin).toBe(240);
  });
});
