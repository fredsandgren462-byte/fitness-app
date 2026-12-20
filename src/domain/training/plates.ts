/** Plate maths for a barbell loaded symmetrically. All weights in kg. */

export interface PlateCount {
  plateKg: number;
  count: number;
}

export interface PlateLoadout {
  /** Plates for ONE side, heaviest first. */
  perSide: PlateCount[];
  /** What the bar weighs with these plates. */
  totalKg: number;
  /** totalKg equals the target. */
  exact: boolean;
  /** Target − total (≥ 0): what could not be made with the plates available. */
  shortByKg: number;
  /** Target is lighter than the empty bar. */
  belowBar: boolean;
}

const GRAMS = 1000;
const toGrams = (kg: number) => Math.round(kg * GRAMS);
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * The heaviest load ≤ target that the plates can make, using as few plates as possible.
 * Plates are assumed available in pairs without limit. Uses dynamic programming rather than
 * "largest plate first", which fails for sets like {15, 10} (20 per side = 10 + 10, not 15 + ?).
 */
export function plateLoadout(
  targetKg: number,
  barKg: number,
  platesKg: readonly number[],
): PlateLoadout {
  if (!(barKg >= 0) || !Number.isFinite(targetKg)) throw new RangeError('invalid bar or target');
  const sizes = [...new Set(platesKg.map(toGrams).filter((g) => g > 0))].sort((a, b) => b - a);
  const bar = toGrams(barKg);
  const target = toGrams(targetKg);

  if (target <= bar || sizes.length === 0) {
    const belowBar = target < bar;
    return {
      perSide: [],
      totalKg: barKg,
      exact: target === bar,
      shortByKg: belowBar ? 0 : (target - bar) / GRAMS,
      belowBar,
    };
  }

  const unit = sizes.reduce(gcd);
  const sideUnits = Math.floor((target - bar) / 2 / unit);
  const plateUnits = sizes.map((g) => g / unit);

  // best[s] = fewest plates summing to exactly s units; from[s] = last plate index used.
  const best = new Array<number>(sideUnits + 1).fill(Infinity);
  const from = new Array<number>(sideUnits + 1).fill(-1);
  best[0] = 0;
  for (let s = 1; s <= sideUnits; s++) {
    for (let i = 0; i < plateUnits.length; i++) {
      const p = plateUnits[i] as number;
      const prev = s - p;
      if (prev >= 0 && (best[prev] as number) + 1 < (best[s] as number)) {
        best[s] = (best[prev] as number) + 1;
        from[s] = i;
      }
    }
  }

  let reach = sideUnits;
  while (reach > 0 && best[reach] === Infinity) reach--;

  const counts = new Map<number, number>();
  for (let s = reach; s > 0;) {
    const i = from[s] as number;
    const g = sizes[i] as number;
    counts.set(g, (counts.get(g) ?? 0) + 1);
    s -= plateUnits[i] as number;
  }

  const perSide = [...counts.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([g, count]) => ({ plateKg: g / GRAMS, count }));
  const totalGrams = bar + 2 * reach * unit;
  return {
    perSide,
    totalKg: totalGrams / GRAMS,
    exact: totalGrams === target,
    shortByKg: (target - totalGrams) / GRAMS,
    belowBar: false,
  };
}
