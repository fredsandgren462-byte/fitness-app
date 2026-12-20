/**
 * Canonical storage units: kg, g, cm, kcal, min (durations), s (rest), m (distance).
 * Conversions happen only for display.
 */

/** Exact by definition (international avoirdupois pound, 1959). */
export const KG_PER_LB = 0.45359237;
/** Exact by definition. */
export const CM_PER_INCH = 2.54;
/** Thermochemical calorie, the conversion used on EU food labels (Regulation (EU) No 1169/2011). */
export const KJ_PER_KCAL = 4.184;

export const kgToLb = (kg: number): number => kg / KG_PER_LB;
export const lbToKg = (lb: number): number => lb * KG_PER_LB;
export const cmToInches = (cm: number): number => cm / CM_PER_INCH;
export const inchesToCm = (inches: number): number => inches * CM_PER_INCH;
export const kcalToKj = (kcal: number): number => kcal * KJ_PER_KCAL;
export const kjToKcal = (kj: number): number => kj / KJ_PER_KCAL;

function decimalsOf(step: number): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
}

/** Round to the nearest multiple of `step` without binary float noise (roundTo(0.1 + 0.2, 0.1) = 0.3). */
export function roundTo(value: number, step: number): number {
  if (!(step > 0)) throw new RangeError(`step must be > 0: ${step}`);
  const rounded = Math.round(value / step) * step;
  return Number(rounded.toFixed(decimalsOf(step)));
}

export function ceilTo(value: number, step: number): number {
  if (!(step > 0)) throw new RangeError(`step must be > 0: ${step}`);
  // Subtract a tiny epsilon so exact multiples are not bumped up by float noise.
  const ceiled = Math.ceil(value / step - 1e-9) * step;
  return Number(ceiled.toFixed(decimalsOf(step)));
}

export function clamp(value: number, min: number, max: number): number {
  if (min > max) throw new RangeError(`min > max: ${min} > ${max}`);
  return Math.min(max, Math.max(min, value));
}
