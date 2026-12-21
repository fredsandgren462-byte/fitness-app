import { asc, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
  DEFAULT_DAY_BOUNDARY_MIN,
  dayKeyFor,
  type DayKey,
  type IsoWeekday,
} from '@/domain/time/dayKey';
import { DEFAULT_FAT_PCT } from '@/domain/energy/constants';
import { PROFILE_LIMITS } from '@/domain/profile/types';
import {
  DEFAULT_BAR_KG,
  DEFAULT_PLATES_KG,
  DEFAULT_REST_COMPOUND_S,
  DEFAULT_REST_ISOLATION_S,
  REST_LIMITS_S,
} from '@/domain/training/constants';
import { DEFAULT_PROGRESSION_KG, PROGRESSION_STEP_LIMITS_KG } from '@/domain/training/progression';
import { EFFORT_SCALES, type EffortScale } from '@/domain/training/types';
import { DERIVED_TABLES, refreshWeeks } from '../derived/training';
import { settings } from '../schema';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';

export const THEMES = ['system', 'dark', 'light'] as const;
export type ThemePreference = (typeof THEMES)[number];

export interface AppSettings {
  id: string;
  /** null = follow the device language. */
  locale: string | null;
  theme: ThemePreference;
  dayBoundaryMin: number;
  weekStartsOn: IsoWeekday;
  proteinGPerKg: number;
  fatPct: number;
  allowBelowBmr: boolean;
  effortScale: EffortScale;
  barKg: number;
  /** Plate sizes available, heaviest first. */
  platesKg: number[];
  restCompoundS: number;
  restIsolationS: number;
  /** Double-progression load steps (kg) for upper- and lower-body lifts. */
  progressionUpperKg: number;
  progressionLowerKg: number;
}

export type SettingsPatch = Partial<Omit<AppSettings, 'id'>>;

export const DEFAULT_SETTINGS: Omit<AppSettings, 'id'> = {
  locale: null,
  theme: 'system',
  dayBoundaryMin: DEFAULT_DAY_BOUNDARY_MIN,
  weekStartsOn: 1,
  proteinGPerKg: 1.8,
  fatPct: DEFAULT_FAT_PCT,
  allowBelowBmr: false,
  effortScale: 'rir',
  barKg: DEFAULT_BAR_KG,
  platesKg: [...DEFAULT_PLATES_KG],
  restCompoundS: DEFAULT_REST_COMPOUND_S,
  restIsolationS: DEFAULT_REST_ISOLATION_S,
  progressionUpperKg: DEFAULT_PROGRESSION_KG.upperKg,
  progressionLowerKg: DEFAULT_PROGRESSION_KG.lowerKg,
};

const L = PROFILE_LIMITS;
const restSeconds = z.number().int().min(REST_LIMITS_S.min).max(REST_LIMITS_S.max);
const stepKg = z.number().min(PROGRESSION_STEP_LIMITS_KG.min).max(PROGRESSION_STEP_LIMITS_KG.max);
export const settingsPatchSchema = z
  .object({
    locale: z.string().min(2).max(35).nullable(),
    theme: z.enum(THEMES),
    dayBoundaryMin: z
      .number()
      .int()
      .min(0)
      .max(23 * 60 + 59),
    weekStartsOn: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
    ]),
    proteinGPerKg: z.number().min(L.proteinGPerKg.min).max(L.proteinGPerKg.max),
    fatPct: z.number().min(L.fatPct.min).max(L.fatPct.max),
    allowBelowBmr: z.boolean(),
    effortScale: z.enum(EFFORT_SCALES),
    barKg: z.number().min(0).max(50),
    platesKg: z
      .array(z.number().positive().max(50))
      .max(20)
      .transform((a) => [...new Set(a)].sort((x, y) => y - x)),
    restCompoundS: restSeconds,
    restIsolationS: restSeconds,
    progressionUpperKg: stepKg,
    progressionLowerKg: stepKg,
  })
  .partial();

const rowSchema = settingsPatchSchema.required().extend({ id: z.string() });

type Row = typeof settings.$inferSelect;

function toSettings(row: Row): AppSettings {
  return rowSchema.parse({
    id: row.id,
    locale: row.locale,
    theme: row.theme,
    dayBoundaryMin: row.dayBoundaryMin,
    weekStartsOn: row.weekStartsOn,
    proteinGPerKg: row.proteinGPerKg,
    fatPct: row.fatPct,
    allowBelowBmr: row.allowBelowBmr,
    effortScale: row.effortScale,
    barKg: row.barKg,
    platesKg: JSON.parse(row.platesKg) as unknown,
    restCompoundS: row.restCompoundS,
    restIsolationS: row.restIsolationS,
    progressionUpperKg: row.progressionUpperKg,
    progressionLowerKg: row.progressionLowerKg,
  });
}

/** Settings → column values (plates are stored as JSON text). */
function toColumns(patch: SettingsPatch) {
  const { platesKg, ...rest } = patch;
  return platesKg === undefined ? rest : { ...rest, platesKg: JSON.stringify(platesKg) };
}

export function selectSettings(db: AppDatabase): AppSettings | null {
  const row = db
    .select()
    .from(settings)
    .where(isNull(settings.deletedAt))
    .orderBy(asc(settings.createdAt))
    .limit(1)
    .get();
  return row ? toSettings(row) : null;
}

/** Writes defaults when no settings row exists yet. Call inside a transaction. */
export function ensureSettings(
  db: AppDatabase,
  deps: Pick<RepoDeps, 'clock' | 'newId'>,
): AppSettings {
  const existing = selectSettings(db);
  if (existing) return existing;
  const now = deps.clock.now();
  const row = {
    id: deps.newId(),
    ...DEFAULT_SETTINGS,
    platesKg: JSON.stringify(DEFAULT_SETTINGS.platesKg),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  db.insert(settings).values(row).run();
  return toSettings(row);
}

export function updateSettings(
  db: AppDatabase,
  deps: Pick<RepoDeps, 'clock' | 'newId'>,
  patch: SettingsPatch,
): AppSettings {
  const valid = settingsPatchSchema.parse(patch);
  const current = ensureSettings(db, deps);
  const next: AppSettings = { ...current, ...valid };
  db.update(settings)
    .set({ ...toColumns(valid), updatedAt: deps.clock.now() })
    .where(isNull(settings.deletedAt))
    .run();
  return next;
}

/** The user's current logical day. */
export function todayKey(
  deps: Pick<RepoDeps, 'clock'>,
  s: Pick<AppSettings, 'dayBoundaryMin'>,
): DayKey {
  const now = deps.clock.now();
  return dayKeyFor(now, deps.clock.offsetAt(now), s.dayBoundaryMin);
}

export function createSettingsRepo(deps: RepoDeps) {
  return {
    /** Stored settings, or defaults if none were saved yet (never writes). */
    get(): AppSettings {
      return selectSettings(deps.db) ?? { id: '', ...DEFAULT_SETTINGS };
    },
    update(patch: SettingsPatch): AppSettings {
      const weekChange = patch.weekStartsOn !== undefined;
      return writeTx(deps, weekChange ? ['settings', ...DERIVED_TABLES] : ['settings'], (tx) => {
        const before = ensureSettings(tx, deps);
        const next = updateSettings(tx, deps, patch);
        // Weekly volume is keyed by the first day of the week.
        if (next.weekStartsOn !== before.weekStartsOn) refreshWeeks(tx, null, next.weekStartsOn);
        return next;
      });
    },
    today(): DayKey {
      return todayKey(deps, this.get());
    },
  };
}
