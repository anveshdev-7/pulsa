export const METRICS = {
  water: { label: 'Water', unit: 'glasses', agg: 'sum', min: 1, max: 30 },
  sleep: { label: 'Sleep', unit: 'hours', agg: 'last', min: 0, max: 24 },
  steps: { label: 'Steps', unit: 'steps', agg: 'last', min: 0, max: 100000 },
  weight: { label: 'Weight', unit: 'kg', agg: 'last', min: 1, max: 400 },
  heart: { label: 'Heart rate', unit: 'bpm', agg: 'last', min: 20, max: 250 },
  mood: { label: 'Mood', unit: '1 to 5', agg: 'last', min: 1, max: 5 },
} as const;
export type Kind = keyof typeof METRICS;
export type Entry = { id: string; kind: string; value: number; recorded_at: string };

export function lastDays(n: number, now = new Date()): Date[] {
  return Array.from({ length: n }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1 - i)));
}
/** One value per local day: water adds up, everything else takes the latest reading. Rows must be oldest first. */
export function summarise(kind: Kind, rows: Entry[], day: Date): number | null {
  const same = rows.filter((r) => r.kind === kind && new Date(r.recorded_at).toDateString() === day.toDateString()).map((r) => Number(r.value));
  if (!same.length) return null;
  return METRICS[kind].agg === 'sum' ? same.reduce((a, b) => a + b, 0) : same[same.length - 1];
}
