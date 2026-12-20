import Storage from 'expo-sqlite/kv-store';
import { DB_NAMES, type DbName } from './client';

const KEY = 'selected-db';

/** Which database is active. Stored outside both databases, since it chooses between them. */
export function readSelectedDb(): DbName {
  const value = Storage.getItemSync(KEY);
  return (DB_NAMES as readonly string[]).includes(value ?? '') ? (value as DbName) : 'app';
}

export function writeSelectedDb(name: DbName): void {
  Storage.setItemSync(KEY, name);
}
