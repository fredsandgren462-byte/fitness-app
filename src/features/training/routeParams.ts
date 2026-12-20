import type { PickTarget } from './ExercisePickerScreen';

/** `?to=workout&id=…` → where a picked or new exercise goes; anything else → browse. */
export function parsePickTarget(params: { to?: string; id?: string }): PickTarget | null {
  if ((params.to === 'workout' || params.to === 'routine') && params.id) {
    return { to: params.to, id: params.id };
  }
  return null;
}
