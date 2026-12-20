/** "04:00" — 24-hour clock with leading zeros, the same in every supported locale. */
export function formatBoundary(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
