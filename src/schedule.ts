const STEP: Record<string, number> = { hourly: 2 * 3600_000, daily: 86400_000, weekly: 7 * 86400_000 };
/** The next time after `now` on the reminder's own rhythm, or null for a one-off. */
export function nextRun(current: string, repeat: string, now = Date.now()): string | null {
  const step = STEP[repeat];
  if (!step) return null;
  const at = Date.parse(current);
  return new Date(at + step * (Math.max(0, Math.floor((now - at) / step)) + 1)).toISOString();
}
