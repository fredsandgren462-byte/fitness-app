import { create } from 'zustand';

export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface ToastState {
  current: { id: number; message: string; action?: ToastAction } | null;
  show: (message: string, action?: ToastAction) => void;
  dismiss: () => void;
}

let nextId = 1;

/** One message at a time, with an optional Undo-style action (preferred over confirm dialogs). */
export const useToastStore = create<ToastState>((set) => ({
  current: null,
  show: (message, action) => set({ current: { id: nextId++, message, action } }),
  dismiss: () => set({ current: null }),
}));
