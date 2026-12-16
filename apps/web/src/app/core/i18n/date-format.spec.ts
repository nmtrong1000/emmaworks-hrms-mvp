import { getCompanyToday } from './date-format';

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
