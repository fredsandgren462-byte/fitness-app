import { create } from 'zustand';
import type { DbName } from '@/db/react';

interface AppState {
  /** Which database is open: your data ('app') or demo data ('demo'). */
  dbName: DbName;
  setDbName: (name: DbName) => void;
  /** Bumped to force a remount of the data layer (e.g. after regenerating demo data). */
  dbGeneration: number;
  bumpDbGeneration: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  dbName: 'app',
  setDbName: (dbName) => set({ dbName }),
  dbGeneration: 0,
  bumpDbGeneration: () => set((s) => ({ dbGeneration: s.dbGeneration + 1 })),
}));
