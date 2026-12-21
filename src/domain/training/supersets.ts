/**
 * Supersets are consecutive exercises sharing a group id. Only runs of two or more count; labels
 * (A, B, …) follow the order of runs, so they are always correct after reordering.
 */

export interface Groupable {
  supersetGroup: string | null;
}

/** Index ranges [start, end] of each superset run. */
function runs(items: readonly Groupable[]): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  while (i < items.length) {
    const g = items[i]?.supersetGroup ?? null;
    let j = i;
    while (g !== null && j + 1 < items.length && items[j + 1]?.supersetGroup === g) j++;
    if (g !== null && j > i) out.push([i, j]);
    i = j + 1;
  }
  return out;
}

/** Label per item ("A", "B", …) or null when the item is not in a superset. */
export function supersetLabels(items: readonly Groupable[]): (string | null)[] {
  const labels = items.map<string | null>(() => null);
  runs(items).forEach(([start, end], k) => {
    const label = k < 26 ? String.fromCharCode(65 + k) : `S${k + 1}`;
    for (let i = start; i <= end; i++) labels[i] = label;
  });
  return labels;
}

/** Rest after a set unless the next exercise in the same superset comes straight after. */
export function restsAfterSet(items: readonly Groupable[], index: number): boolean {
  return !runs(items).some(([start, end]) => index >= start && index < end);
}

/** Groups with only one member are cleared (null), so stored data never has orphan groups. */
export function normalizeSupersetGroups(items: readonly Groupable[]): (string | null)[] {
  const result = items.map<string | null>(() => null);
  for (const [start, end] of runs(items)) {
    for (let i = start; i <= end; i++) result[i] = items[i]?.supersetGroup ?? null;
  }
  return result;
}

/**
 * Joins item `index` to the superset of the item before it (on), or takes it out (off).
 * `newGroupId` is used when the item before is not yet in a superset.
 */
export function toggleSupersetWithPrevious(
  items: readonly Groupable[],
  index: number,
  on: boolean,
  newGroupId: string,
): (string | null)[] {
  const groups = items.map((i) => i.supersetGroup);
  if (index <= 0 || index >= items.length) return normalizeSupersetGroups(items);
  if (on) {
    const prev = groups[index - 1] ?? null;
    const g = prev ?? newGroupId;
    // The item brings its own superset partners along (its run moves into the new group).
    const own = groups[index] ?? null;
    groups[index - 1] = g;
    groups[index] = g;
    for (let i = index + 1; own !== null && i < groups.length && groups[i] === own; i++)
      groups[i] = g;
  } else {
    // Leaving splits the run: the items after keep a group of their own.
    const g = groups[index];
    groups[index] = null;
    for (let i = index + 1; i < groups.length && g !== null && groups[i] === g; i++) {
      groups[i] = `${g}~${index}`;
    }
  }
  return normalizeSupersetGroups(groups.map((supersetGroup) => ({ supersetGroup })));
}

/** Moves an item one place up (−1) or down (+1). Returns the new order of indexes. */
export function moveIndex(length: number, index: number, dir: -1 | 1): number[] {
  const order = Array.from({ length }, (_, i) => i);
  const to = index + dir;
  if (index < 0 || index >= length || to < 0 || to >= length) return order;
  order[index] = to;
  order[to] = index;
  return order;
}
