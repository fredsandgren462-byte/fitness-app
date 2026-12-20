import type { Config } from 'drizzle-kit';

// Setup per the Drizzle Expo guide: dialect sqlite + driver expo generates
// SQL files plus a migrations.js bundle that useMigrations() applies at startup.
export default {
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  dialect: 'sqlite',
  driver: 'expo',
} satisfies Config;
