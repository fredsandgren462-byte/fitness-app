import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Clock } from '@/domain/time/clock';
import { createChangeBus, type ChangeBus } from '../bus';
import { openAppDatabase, type DbName } from '../client';
import migrations from '../migrations/migrations';
import { createRepos, type Repos } from '../repositories';
import type { AppDatabase } from '../types';

interface DbContextValue {
  name: DbName;
  repos: Repos;
  bus: ChangeBus;
  /** The same clock the repositories use, so screens and stored times agree (fake in tests). */
  clock: Clock;
}

const DbContext = createContext<DbContextValue | null>(null);

type Status = { state: 'migrating' } | { state: 'ready' } | { state: 'error'; error: Error };

export interface DatabaseProviderProps {
  /** Remount (change `key`) when switching databases. */
  name: DbName;
  clock: Clock;
  newId: () => string;
  /** Runs once after migrations, before children render (e.g. demo seeding). */
  onReady?: (ctx: { name: DbName; db: AppDatabase; repos: Repos }) => void;
  loading: ReactNode;
  renderError: (error: Error) => ReactNode;
  children: ReactNode;
}

/** Opens the database, applies pending migrations, then provides repositories to the tree. */
export function DatabaseProvider({
  name,
  clock,
  newId,
  onReady,
  loading,
  renderError,
  children,
}: DatabaseProviderProps) {
  const value = useMemo<DbContextValue>(() => {
    const { db } = openAppDatabase(name);
    const bus = createChangeBus();
    return { name, bus, clock, repos: createRepos({ db, clock, newId, bus }) };
  }, [name, clock, newId]);
  const [status, setStatus] = useState<Status>({ state: 'migrating' });

  useEffect(() => {
    let cancelled = false;
    const { db } = openAppDatabase(name);
    // `migrate` is the function behind Drizzle's useMigrations hook; calling it directly lets us
    // seed demo data after migrations and re-run when the database changes.
    migrate(db as Parameters<typeof migrate>[0], migrations)
      .then(() => {
        value.repos.exercises.syncCatalog();
        onReady?.({ name, db, repos: value.repos });
        // After seeding: builds the progress caches once (first launch after migration 0002, or
        // after a change to the derivation rules).
        value.repos.progress.ensureDerived();
        if (!cancelled) setStatus({ state: 'ready' });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setStatus({ state: 'error', error: e instanceof Error ? e : new Error(String(e)) });
      });
    return () => {
      cancelled = true;
    };
  }, [name, value, onReady]);

  if (status.state === 'error') return <>{renderError(status.error)}</>;
  if (status.state === 'migrating') return <>{loading}</>;
  return <DbContext.Provider value={value}>{children}</DbContext.Provider>;
}

export function useDb(): DbContextValue {
  const ctx = useContext(DbContext);
  if (!ctx) throw new Error('useDb must be used inside <DatabaseProvider>');
  return ctx;
}

/** For tests: provide repos without opening a real database. */
export function TestDbProvider({
  value,
  children,
}: {
  value: DbContextValue;
  children: ReactNode;
}) {
  return <DbContext.Provider value={value}>{children}</DbContext.Provider>;
}
