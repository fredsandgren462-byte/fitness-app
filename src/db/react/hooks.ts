import { useEffect, useMemo, useState } from 'react';
import type { Clock } from '@/domain/time/clock';
import type { TableName } from '../bus';
import type { Repos } from '../repositories';
import { useDb } from './DatabaseProvider';

export function useRepos(): Repos {
  return useDb().repos;
}

/** The app clock (Date.now on the phone, a fake in tests). */
export function useClock(): Clock {
  return useDb().clock;
}

/**
 * Runs a synchronous repository query and re-runs it when any of `tables` changes.
 * The database is the source of truth; this hook is the only way screens read from it.
 *
 * `query` is usually an inline arrow, so it is deliberately not a memo dependency. If it closes
 * over a value (e.g. a day), pass that value as `key` so the query re-runs when it changes.
 */
export function useRepoQuery<T>(
  query: (repos: Repos) => T,
  tables: readonly TableName[],
  key: string | number = '',
): T {
  const { repos, bus } = useDb();
  const [version, setVersion] = useState(0);
  const tableKey = tables.join('|');

  useEffect(
    () => bus.subscribe(tableKey.split('|') as TableName[], () => setVersion((v) => v + 1)),
    [bus, tableKey],
  );

  // eslint-disable-next-line react-hooks/exhaustive-deps -- see `key` above
  return useMemo(() => query(repos), [repos, version, key]);
}
