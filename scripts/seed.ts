/**
 * npm run seed — writes the demo history into ./demo.db (better-sqlite3) using the same
 * migrations and generator the app uses in Demo mode. Handy for inspecting data with any
 * SQLite viewer and for checking that every chart has something to show.
 */
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from '../src/db/schema';
import { seedDemoData } from '../src/db/seed/demo';
import type { AppDatabase } from '../src/db/types';

const file = path.resolve(process.cwd(), 'demo.db');
fs.rmSync(file, { force: true });
const sqlite = new Database(file);
const db = drizzle({ client: sqlite, schema });
migrate(db, { migrationsFolder: path.resolve(__dirname, '../src/db/migrations') });

const offsetAt = (ms: number) => 0 - new Date(ms).getTimezoneOffset();
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const summary = seedDemoData(db as unknown as AppDatabase, {
  nowMs: Date.now(),
  offsetAt,
  timeZone,
});

const counts = ['profile', 'settings', 'target', 'weight_entry'].map((t) => {
  const row = sqlite.prepare(`select count(*) as c from ${t}`).get() as { c: number };
  return `${t}: ${row.c}`;
});
console.log(`Demo data written to ${file}`);
console.log(`Days ${summary.firstDay} → ${summary.lastDay}`);
console.log(counts.join('\n'));
sqlite.close();
