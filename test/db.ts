import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'node:path';
import { createChangeBus, type TableName } from '@/db/bus';
import { createRepos } from '@/db/repositories';
import * as schema from '@/db/schema';
import type { AppDatabase, RepoDeps } from '@/db/types';
import { fixedClock } from '@/domain/time/clock';

export const MIGRATIONS_DIR = path.join(__dirname, '..', 'src', 'db', 'migrations');

/** In-memory SQLite with the SAME migrations the phone runs. */
export function createTestDatabase(): { db: AppDatabase; sqlite: Database.Database } {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle({ client: sqlite, schema });
  migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return { db: db as unknown as AppDatabase, sqlite };
}

/** Repos wired to an in-memory DB, a fake clock (default 2026-12-20 12:00 Stockholm) and counting ids. */
export function createTestRepos(
  opts: { nowIso?: string; offsetMin?: number; withCatalog?: boolean } = {},
) {
  const { db, sqlite } = createTestDatabase();
  const clock = fixedClock(Date.parse(opts.nowIso ?? '2026-12-20T11:00:00Z'), opts.offsetMin ?? 60);
  let n = 0;
  const newId = () => `id-${String(++n).padStart(4, '0')}`;
  const bus = createChangeBus();
  const emitted: TableName[][] = [];
  bus.subscribe(['profile', 'settings', 'target', 'weight_entry'], () => undefined);
  const originalEmit = bus.emit.bind(bus);
  bus.emit = (tables) => {
    emitted.push([...tables]);
    originalEmit(tables);
  };
  const deps: RepoDeps = { db, clock, newId, bus };
  const repos = createRepos(deps);
  if (opts.withCatalog !== false) repos.exercises.syncCatalog();
  emitted.length = 0;
  return { repos, deps, clock, sqlite, emitted };
}

/** The worked example used across tests: 34-year-old man, 182 cm, 86 kg, moderate, losing 0.5 %/week. */
export const EXAMPLE_PROFILE = {
  sex: 'male',
  birthYear: 1992,
  heightCm: 182,
  activityLevel: 'moderate',
  goal: 'lose_fat',
  ratePctPerWeek: -0.5,
  experience: 'intermediate',
  dietTags: [],
} as const satisfies import('@/domain/profile/types').Profile;

/** A test database where onboarding is already done. */
export function createOnboardedRepos(opts: Parameters<typeof createTestRepos>[0] = {}) {
  const t = createTestRepos(opts);
  t.repos.actions.completeOnboarding({
    profile: { ...EXAMPLE_PROFILE, dietTags: [] },
    weightKg: 86,
    timeZone: 'Europe/Stockholm',
  });
  return t;
}
