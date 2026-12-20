import { createTestDatabase } from '../../../test/db';
import { stockholm } from '../../../test/timezones';
import { createChangeBus } from '../bus';
import { createRepos } from '../repositories';
import { fixedClock } from '@/domain/time/clock';
import { seedDemoData } from './demo';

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
