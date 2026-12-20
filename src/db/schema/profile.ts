import { index, integer, real, text, sqliteTable } from 'drizzle-orm/sqlite-core';
import { idColumn, syncColumns } from './common';

export const profile = sqliteTable('profile', {
  id: idColumn(),
  sex: text('sex').notNull(),
  birthYear: integer('birth_year').notNull(),
  heightCm: real('height_cm').notNull(),
  activityLevel: text('activity_level').notNull(),
  goal: text('goal').notNull(),
  ratePctPerWeek: real('rate_pct_per_week').notNull(),
  experience: text('experience').notNull(),
  /** JSON array of DietTag, validated with Zod on read. */
  dietTags: text('diet_tags').notNull(),
  /** IANA zone, e.g. Europe/Stockholm. Records store their own offset; this is for display/import. */
  timeZone: text('time_zone').notNull(),
  onboardedAt: integer('onboarded_at').notNull(),
  ...syncColumns(),
});

export const settings = sqliteTable('settings', {
  id: idColumn(),
  /** null = follow the device language. */
  locale: text('locale'),
  theme: text('theme').notNull(),
  dayBoundaryMin: integer('day_boundary_min').notNull(),
  weekStartsOn: integer('week_starts_on').notNull(),
  proteinGPerKg: real('protein_g_per_kg').notNull(),
  fatPct: real('fat_pct').notNull(),
  /** Explicit override: allow an energy target below estimated BMR. */
  allowBelowBmr: integer('allow_below_bmr', { mode: 'boolean' }).notNull(),
  // Training (added in migration 0001; defaults fill existing rows).
  effortScale: text('effort_scale').notNull().default('rir'),
  barKg: real('bar_kg').notNull().default(20),
  /** JSON array of plate sizes in kg, validated with Zod on read. */
  platesKg: text('plates_kg').notNull().default('[25,20,15,10,5,2.5,1.25]'),
  restCompoundS: integer('rest_compound_s').notNull().default(120),
  restIsolationS: integer('rest_isolation_s').notNull().default(90),
  // Progress (added in migration 0002): double-progression load steps.
  progressionUpperKg: real('progression_upper_kg').notNull().default(2.5),
  progressionLowerKg: real('progression_lower_kg').notNull().default(5),
  ...syncColumns(),
});

export const target = sqliteTable(
  'target',
  {
    id: idColumn(),
    effectiveDayKey: text('effective_day_key').notNull(),
    kcal: real('kcal').notNull(),
    proteinG: real('protein_g').notNull(),
    fatG: real('fat_g').notNull(),
    carbsG: real('carbs_g').notNull(),
    fibreG: real('fibre_g'),
    source: text('source').notNull(),
    bmrKcal: real('bmr_kcal').notNull(),
    tdeeKcal: real('tdee_kcal').notNull(),
    /** JSON { reasons, notes } from the domain, validated with Zod on read. */
    explanation: text('explanation').notNull(),
    belowBmrOverride: integer('below_bmr_override', { mode: 'boolean' }).notNull(),
    ...syncColumns(),
  },
  (t) => [index('target_effective_day_idx').on(t.effectiveDayKey)],
);
