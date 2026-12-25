import { describe, expect, it } from 'vitest';
import { lastDays, summarise } from './health';
const at = (h: number) => new Date(2026, 11, 25, h).toISOString();
const rows = [{ id: '1', kind: 'water', value: 1, recorded_at: at(8) }, { id: '2', kind: 'water', value: 2, recorded_at: at(12) },
  { id: '3', kind: 'weight', value: 70, recorded_at: at(8) }, { id: '4', kind: 'weight', value: 69.5, recorded_at: at(20) }];
describe('dashboard summaries', () => {
  const day = new Date(2026, 11, 25);
  it('adds water and takes the latest weight', () => { expect(summarise('water', rows, day)).toBe(3); expect(summarise('weight', rows, day)).toBe(69.5); });
  it('returns null with no entry', () => expect(summarise('sleep', rows, day)).toBeNull());
  it('lists days oldest first', () => { const d = lastDays(7, day); expect(d).toHaveLength(7); expect(d[6].getDate()).toBe(25); expect(d[0].getDate()).toBe(19); });
});
