import { asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
  ACTIVITY_LEVELS,
  DIET_TAGS,
  EXPERIENCE_LEVELS,
  GOALS,
  PROFILE_LIMITS,
  SEXES,
  type Profile,
} from '@/domain/profile/types';
import { profile } from '../schema';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';

export interface ProfileRecord extends Profile {
  id: string;
  timeZone: string;
  onboardedAt: number;
}

const L = PROFILE_LIMITS;

/** Validates profile input from forms and imports (age is checked against "today" by the caller). */
export const profileSchema = z.object({
  sex: z.enum(SEXES),
  birthYear: z.number().int().min(1900).max(2100),
  heightCm: z.number().min(L.heightCm.min).max(L.heightCm.max),
  activityLevel: z.enum(ACTIVITY_LEVELS),
  goal: z.enum(GOALS),
  ratePctPerWeek: z.number().min(L.ratePctPerWeek.min).max(L.ratePctPerWeek.max),
  experience: z.enum(EXPERIENCE_LEVELS),
  dietTags: z.array(z.enum(DIET_TAGS)),
});

const recordSchema = profileSchema.extend({
  id: z.string(),
  timeZone: z.string().min(1),
  onboardedAt: z.number().int(),
});

type Row = typeof profile.$inferSelect;

function toRecord(row: Row): ProfileRecord {
  return recordSchema.parse({ ...row, dietTags: JSON.parse(row.dietTags) as unknown });
}

export function selectProfile(db: AppDatabase): ProfileRecord | null {
  const row = db
    .select()
    .from(profile)
    .where(isNull(profile.deletedAt))
    .orderBy(asc(profile.createdAt))
    .limit(1)
    .get();
  return row ? toRecord(row) : null;
}

export function upsertProfile(
  db: AppDatabase,
  deps: Pick<RepoDeps, 'clock' | 'newId'>,
  input: Profile & { timeZone: string },
): ProfileRecord {
  const valid = profileSchema.parse(input);
  const timeZone = z.string().min(1).parse(input.timeZone);
  const now = deps.clock.now();
  const existing = selectProfile(db);
  const values = { ...valid, dietTags: JSON.stringify(valid.dietTags), timeZone };

  if (existing) {
    db.update(profile)
      .set({ ...values, updatedAt: now })
      .where(eq(profile.id, existing.id))
      .run();
    return { ...existing, ...valid, timeZone };
  }
  const id = deps.newId();
  db.insert(profile)
    .values({ id, ...values, onboardedAt: now, createdAt: now, updatedAt: now, deletedAt: null })
    .run();
  return { id, ...valid, timeZone, onboardedAt: now };
}

export function createProfileRepo(deps: RepoDeps) {
  return {
    get: (): ProfileRecord | null => selectProfile(deps.db),
    save: (input: Profile & { timeZone: string }): ProfileRecord =>
      writeTx(deps, ['profile'], (tx) => upsertProfile(tx, deps, input)),
  };
}
