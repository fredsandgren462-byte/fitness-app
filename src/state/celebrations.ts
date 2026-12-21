import { create } from 'zustand';

/** The set whose record was just celebrated, so only its badge pops in (UI state only). */
export const useCelebrations = create<{
  setId: string | null;
  celebrate: (setId: string) => void;
}>((set) => ({
  setId: null,
  celebrate: (setId) => set({ setId }),
}));
