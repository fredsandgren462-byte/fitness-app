import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type { Clock } from '@/domain/time/clock';
import type { ChangeBus, TableName } from './bus';
import type * as schema from './schema';

/** Both expo-sqlite (phone) and better-sqlite3 (tests) are synchronous Drizzle drivers. */
export type AppDatabase = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

export interface RepoDeps {
  db: AppDatabase;
  clock: Clock;
  newId: () => string;
  bus: ChangeBus;
}

/**
 * Run writes in one transaction, then notify listeners once it has committed.
 * Listeners never observe a half-written state.
 */
export function writeTx<T>(
  deps: RepoDeps,
  tables: readonly TableName[],
  fn: (tx: AppDatabase) => T,
): T {
  const result = deps.db.transaction((tx) => fn(tx as unknown as AppDatabase));
  deps.bus.emit(tables);
  return result;
}
