import { expect, it } from 'vitest';
import { nextRun } from './schedule';
const now = Date.parse('2026-12-25T10:00:00Z');
it('moves a repeating reminder into the future on the same rhythm', () => {
  expect(nextRun('2026-12-22T08:00:00Z', 'daily', now)).toBe('2026-12-26T08:00:00.000Z');
  expect(nextRun('2026-12-25T10:00:00Z', 'hourly', now)).toBe('2026-12-25T12:00:00.000Z');
  expect(nextRun('2026-12-26T08:00:00Z', 'weekly', now)).toBe('2027-01-02T08:00:00.000Z');
});
it('ends a one-off', () => expect(nextRun('2026-12-25T09:00:00Z', 'once', now)).toBeNull());
