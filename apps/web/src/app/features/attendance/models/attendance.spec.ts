import { shiftMonth } from './attendance';

describe('shiftMonth', () => {
  it('moves a month back and forth across a year', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-05', 1)).toBe('2026-06');
  });
});
