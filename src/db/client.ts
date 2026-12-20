import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import * as schema from './schema';
import type { AppDatabase } from './types';

/** Your real data lives in app.db; demo mode uses a separate demo.db so the two never mix. */
export const DB_NAMES = ['app', 'demo'] as const;
export type DbName = (typeof DB_NAMES)[number];

export interface DbHandle {
  name: DbName;
  sqlite: SQLiteDatabase;
  db: AppDatabase;
}

// Opened once per name and kept for the app's lifetime (closing under React effects is error-prone).
const handles = new Map<DbName, DbHandle>();

export function openAppDatabase(name: DbName): DbHandle {
  const cached = handles.get(name);
  if (cached) return cached;
  const sqlite = openDatabaseSync(`${name}.db`);
  sqlite.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const handle: DbHandle = {
    name,
    sqlite,
    db: drizzle(sqlite, { schema }) as unknown as AppDatabase,
  };
  handles.set(name, handle);
  return handle;
}

/** Wipes a database file's contents (used to regenerate demo data). */
export function resetDatabase(name: DbName): void {
  const handle = handles.get(name);
  if (handle) {
    handle.sqlite.closeSync();
    handles.delete(name);
  }
  const sqlite = openDatabaseSync(`${name}.db`);
  const tables = sqlite.getAllSync<{ name: string }>(
    "select name from sqlite_master where type = 'table' and name not like 'sqlite_%'",
  );
  for (const t of tables) sqlite.execSync(`DROP TABLE IF EXISTS "${t.name}"`);
  sqlite.closeSync();
}
