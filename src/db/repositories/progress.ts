import { and, asc, desc, eq, inArray, lt, min } from 'drizzle-orm';
import { z } from 'zod';
import {
  progressionStepKg,
  suggestProgression,
  type Progression,
} from '@/domain/training/progression';
import { PR_KINDS, type PrKind } from '@/domain/training/prs';
import { loadScore, type SessionStat } from '@/domain/training/stats';
import { deloadLoadKg, detectStall, type Stall } from '@/domain/training/stalls';
import { MUSCLES, type LoadType } from '@/domain/training/types';
import type { MuscleSets } from '@/domain/training/volume';
import { weekStartOf, type DayKey } from '@/domain/time/dayKey';
import { derivedIsStale, rebuildDerived, DERIVED_TABLES } from '../derived/training';
import { exerciseSessionStat, muscleWeekVolume, personalRecord } from '../schema';
import { writeTx, type AppDatabase, type RepoDeps } from '../types';
import { selectExercise, type Exercise } from './exercises';
import { NotFoundError } from './routines';
import { ensureSettings, selectSettings, DEFAULT_SETTINGS, todayKey } from './settings';
import { selectItem, selectPreviousSession, selectWorkout } from './workouts';

export interface ExerciseSessionStat extends SessionStat {
  workoutId: string;
  exerciseId: string;
  dayKey: DayKey;
  startedAt: number;
}

export interface PersonalRecord {
  id: string;
  exerciseId: string;
  workoutId: string;
  setEntryId: string | null;
  kind: PrKind;
  value: number;
  previous: number;
  loadKg: number | null;
  reps: number | null;
  achievedAt: number;
}

export interface ExerciseBests {
  e1rm: { kg: number; brzyckiKg: number | null; dayKey: DayKey } | null;
  /** Heaviest load as logged (least assistance on assisted lifts) and the reps done with it. */
  load: { kg: number; reps: number; dayKey: DayKey } | null;
  volume: { kg: number; dayKey: DayKey } | null;
  durationS: { s: number; dayKey: DayKey } | null;
  distanceM: { m: number; dayKey: DayKey } | null;
}

export interface StallInfo extends Stall {
  /** Deload weight (10 % off the last top weight, down to a loadable step); weighted lifts only. */
  deloadKg: number | null;
  stepKg: number;
}

export interface ExerciseProgress {
  /** Oldest first. */
  sessions: ExerciseSessionStat[];
  /** Newest first. */
  records: PersonalRecord[];
  bests: ExerciseBests;
  stall: StallInfo | null;
}

export interface ItemAdvice {
  progression: Progression | null;
  /** Judged on the sessions BEFORE this workout, so it does not flicker while you log. */
  stall: StallInfo | null;
}

const kindSchema = z.enum(PR_KINDS);
const muscleSchema = z.enum(MUSCLES);

type StatRow = typeof exerciseSessionStat.$inferSelect;
const toStat = (r: StatRow): ExerciseSessionStat => ({ ...r, dayKey: r.dayKey as DayKey });
const toRecord = (r: typeof personalRecord.$inferSelect): PersonalRecord => ({
  id: r.id,
  exerciseId: r.exerciseId,
  workoutId: r.workoutId,
  setEntryId: r.setEntryId,
  kind: kindSchema.parse(r.kind),
  value: r.value,
  previous: r.previousValue,
  loadKg: r.loadKg,
  reps: r.reps,
  achievedAt: r.achievedAt,
});

export function bestsOf(
  loadType: LoadType,
  sessions: readonly ExerciseSessionStat[],
): ExerciseBests {
  const out: ExerciseBests = {
    e1rm: null,
    load: null,
    volume: null,
    durationS: null,
    distanceM: null,
  };
  for (const s of sessions) {
    if (s.bestE1rmKg !== null && (!out.e1rm || s.bestE1rmKg > out.e1rm.kg)) {
      out.e1rm = { kg: s.bestE1rmKg, brzyckiKg: s.bestE1rmBrzyckiKg, dayKey: s.dayKey };
    }
    if (s.topLoadKg !== null && s.topReps !== null) {
      const better =
        !out.load ||
        loadScore(loadType, s.topLoadKg) > loadScore(loadType, out.load.kg) ||
        (s.topLoadKg === out.load.kg && s.topReps > out.load.reps);
      if (better) out.load = { kg: s.topLoadKg, reps: s.topReps, dayKey: s.dayKey };
    }
    if (s.volumeKg !== null && (!out.volume || s.volumeKg > out.volume.kg)) {
      out.volume = { kg: s.volumeKg, dayKey: s.dayKey };
    }
    if (s.bestDurationS !== null && (!out.durationS || s.bestDurationS > out.durationS.s)) {
      out.durationS = { s: s.bestDurationS, dayKey: s.dayKey };
    }
    if (s.totalDistanceM !== null && (!out.distanceM || s.totalDistanceM > out.distanceM.m)) {
      out.distanceM = { m: s.totalDistanceM, dayKey: s.dayKey };
    }
  }
  return out;
}

function stallOf(
  ex: Exercise,
  sessions: readonly ExerciseSessionStat[],
  increments: { upperKg: number; lowerKg: number },
): StallInfo | null {
  const stall = detectStall(
    sessions.flatMap((s) =>
      s.bestE1rmKg === null ? [] : [{ dayKey: s.dayKey, e1rmKg: s.bestE1rmKg }],
    ),
  );
  if (!stall) return null;
  const stepKg = progressionStepKg(ex, increments);
  const lastTop = [...sessions].reverse().find((s) => s.topLoadKg !== null)?.topLoadKg ?? null;
  return {
    ...stall,
    stepKg,
    deloadKg: ex.loadType === 'external' && lastTop !== null ? deloadLoadKg(lastTop, stepKg) : null,
  };
}

function selectStats(db: AppDatabase, exerciseId: string, beforeStartedAt?: number) {
  return db
    .select()
    .from(exerciseSessionStat)
    .where(
      and(
        eq(exerciseSessionStat.exerciseId, exerciseId),
        beforeStartedAt === undefined
          ? undefined
          : lt(exerciseSessionStat.startedAt, beforeStartedAt),
      ),
    )
    .orderBy(asc(exerciseSessionStat.startedAt))
    .all()
    .map(toStat);
}

export function createProgressRepo(deps: RepoDeps) {
  const { db } = deps;
  const increments = () => {
    const s = selectSettings(db) ?? DEFAULT_SETTINGS;
    return { upperKg: s.progressionUpperKg, lowerKg: s.progressionLowerKg };
  };

  return {
    /** Rebuilds the caches if they were built with older rules (or never). Call after migrating. */
    ensureDerived: (): boolean => {
      if (!derivedIsStale(db)) return false;
      writeTx(deps, DERIVED_TABLES, (tx) =>
        rebuildDerived(tx, ensureSettings(tx, deps).weekStartsOn),
      );
      return true;
    },

    exercise: (exerciseId: string): ExerciseProgress => {
      const ex = selectExercise(db, exerciseId);
      if (!ex) throw new NotFoundError('exercise', exerciseId);
      const sessions = selectStats(db, exerciseId);
      const records = db
        .select()
        .from(personalRecord)
        .where(eq(personalRecord.exerciseId, exerciseId))
        .orderBy(desc(personalRecord.achievedAt))
        .all()
        .map(toRecord);
      return {
        sessions,
        records,
        bests: bestsOf(ex.loadType, sessions),
        stall: stallOf(ex, sessions, increments()),
      };
    },

    /** Records broken in one workout, in the order they happened. */
    workoutRecords: (workoutId: string): PersonalRecord[] =>
      db
        .select()
        .from(personalRecord)
        .where(eq(personalRecord.workoutId, workoutId))
        .orderBy(asc(personalRecord.achievedAt), asc(personalRecord.kind))
        .all()
        .map(toRecord),

    /** Next-step suggestion and stall flag for an exercise in a workout. */
    advice: (itemId: string): ItemAdvice => {
      const item = selectItem(db, itemId);
      const w = selectWorkout(db, item.workoutId);
      const ex = selectExercise(db, item.exerciseId);
      if (!ex) throw new NotFoundError('exercise', item.exerciseId);
      const inc = increments();
      const prev = selectPreviousSession(db, ex.id, { workoutId: w.id, startedAt: w.startedAt });
      return {
        progression: prev
          ? suggestProgression({
              exercise: ex,
              repMin: item.repMin,
              repMax: item.repMax,
              targetSets: item.targetSets,
              last: prev.sets,
              increments: inc,
            })
          : null,
        stall: stallOf(ex, selectStats(db, ex.id, w.startedAt), inc),
      };
    },

    /** Hard sets per muscle in the week starting `weekKey`. */
    week: (weekKey: DayKey): MuscleSets => {
      const out: MuscleSets = {};
      for (const r of db
        .select()
        .from(muscleWeekVolume)
        .where(eq(muscleWeekVolume.weekKey, weekKey))
        .all()) {
        out[muscleSchema.parse(r.muscle)] = r.hardSets;
      }
      return out;
    },

    /** This week's first day, and the first week with any logged training (null = none yet). */
    weekRange: (): { current: DayKey; first: DayKey | null } => {
      const s = selectSettings(db) ?? DEFAULT_SETTINGS;
      const current = weekStartOf(todayKey(deps, s), s.weekStartsOn);
      const r = db
        .select({ first: min(muscleWeekVolume.weekKey) })
        .from(muscleWeekVolume)
        .get();
      return { current, first: (r?.first ?? null) as DayKey | null };
    },

    /** Weekly totals for several weeks (for a trend), keyed by week start. */
    weeks: (weekKeys: readonly DayKey[]): Map<DayKey, MuscleSets> => {
      const out = new Map<DayKey, MuscleSets>(weekKeys.map((k) => [k, {}]));
      if (weekKeys.length === 0) return out;
      for (const r of db
        .select()
        .from(muscleWeekVolume)
        .where(inArray(muscleWeekVolume.weekKey, [...weekKeys]))
        .all()) {
        const m = out.get(r.weekKey as DayKey);
        if (m) m[muscleSchema.parse(r.muscle)] = r.hardSets;
      }
      return out;
    },
  };
}
