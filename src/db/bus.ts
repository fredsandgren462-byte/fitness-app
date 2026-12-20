/** Tables that publish change events. Extend as tables are added. */
export const TABLES = [
  'profile',
  'settings',
  'target',
  'weight_entry',
  'exercise',
  'exercise_muscle',
  'routine',
  'routine_exercise',
  'workout',
  'workout_exercise',
  'set_entry',
  // Derived caches (Phase 2B): rewritten together with the sets they are computed from.
  'exercise_session_stat',
  'personal_record',
  'muscle_week_volume',
] as const;
export type TableName = (typeof TABLES)[number];

type Listener = () => void;

/**
 * In-process change notifications. Repositories emit AFTER a write commits;
 * useRepoQuery re-runs queries that depend on the changed tables.
 */
export interface ChangeBus {
  emit(tables: readonly TableName[]): void;
  subscribe(tables: readonly TableName[], listener: Listener): () => void;
}

export function createChangeBus(): ChangeBus {
  const listeners = new Map<TableName, Set<Listener>>();
  return {
    emit(tables) {
      const toCall = new Set<Listener>();
      for (const t of tables) listeners.get(t)?.forEach((l) => toCall.add(l));
      toCall.forEach((l) => l());
    },
    subscribe(tables, listener) {
      for (const t of tables) {
        let set = listeners.get(t);
        if (!set) {
          set = new Set();
          listeners.set(t, set);
        }
        set.add(listener);
      }
      return () => {
        for (const t of tables) listeners.get(t)?.delete(listener);
      };
    },
  };
}
