import { getCompanyToday, shiftMonth } from './date-format';

describe('getCompanyToday', () => {
  describe('given the company is in Vietnam, at UTC+7', () => {
    it.each([
      ['2026-12-09T16:59:59Z', '2026-12-09'],
      ['2026-12-09T17:00:00Z', '2026-12-10'],
    ])('when the moment is %s, then the day in Vietnam is %s', (moment, day) => {
      const today = getCompanyToday(new Date(moment));

      expect(today).toBe(day);
    });
  });
});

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
