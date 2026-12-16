import { shiftMonth } from './attendance';

describe('shiftMonth', () => {
  describe('given a month written as YYYY-MM', () => {
    it.each([
      ['2026-01', -1, '2025-12'],
      ['2026-12', 1, '2027-01'],
      ['2026-05', 1, '2026-06'],
    ] as const)('when %s moves by %i, then it is %s', (month, step, expected) => {
      const shifted = shiftMonth(month, step);

      expect(shifted).toBe(expected);
    });
  });
});
