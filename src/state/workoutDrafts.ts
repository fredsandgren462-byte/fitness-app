import { create } from 'zustand';
import type { SetType } from '@/domain/training/types';

/** What the user changed on an exercise's next set before logging it (pre-fill fills the rest). */
export interface SetDraftPatch {
  setType?: SetType;
  loadKg?: number | null;
  reps?: number | null;
  durationS?: number | null;
  distanceM?: number | null;
  rir?: number | null;
  rpe?: number | null;
}

interface WorkoutDraftsState {
  /** Keyed by workout_exercise id. UI state only: logged sets live in the database. */
  drafts: Record<string, SetDraftPatch>;
  patch: (itemId: string, patch: SetDraftPatch) => void;
  clear: (itemId: string) => void;
  reset: () => void;
}

export const useWorkoutDrafts = create<WorkoutDraftsState>((set) => ({
  drafts: {},
  patch: (itemId, patch) =>
    set((s) => ({ drafts: { ...s.drafts, [itemId]: { ...s.drafts[itemId], ...patch } } })),
  clear: (itemId) =>
    set((s) => {
      const { [itemId]: _removed, ...rest } = s.drafts;
      return { drafts: rest };
    }),
  reset: () => set({ drafts: {} }),
}));
