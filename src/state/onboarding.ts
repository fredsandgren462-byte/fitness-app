import { create } from 'zustand';
import { EMPTY_DRAFT, type ProfileDraft } from '@/features/onboarding/validation';

export const ONBOARDING_STEPS = [
  'welcome',
  'about',
  'activity',
  'goal',
  'training',
  'review',
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

interface OnboardingState {
  stepIndex: number;
  draft: ProfileDraft;
  update: (patch: Partial<ProfileDraft>) => void;
  next: () => void;
  back: () => void;
  reset: () => void;
}

/** Form state while onboarding (UI only; nothing is saved until the final step). */
export const useOnboardingStore = create<OnboardingState>((set) => ({
  stepIndex: 0,
  draft: EMPTY_DRAFT,
  update: (patch) => set((s) => ({ draft: { ...s.draft, ...patch } })),
  next: () => set((s) => ({ stepIndex: Math.min(s.stepIndex + 1, ONBOARDING_STEPS.length - 1) })),
  back: () => set((s) => ({ stepIndex: Math.max(s.stepIndex - 1, 0) })),
  reset: () => set({ stepIndex: 0, draft: EMPTY_DRAFT }),
}));
