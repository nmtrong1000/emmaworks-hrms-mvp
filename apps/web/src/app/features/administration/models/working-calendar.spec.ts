import { countDays } from './working-calendar';

describe('countDays', () => {
  describe('given a range in yyyy-MM-dd, weekends and leap days included', () => {
    it.each([
      ['2026-09-02', '2026-09-02', 1],
      ['2026-02-16', '2026-02-20', 5],
      ['2028-02-28', '2028-03-01', 3],
    ])(
      'when the range is %s to %s, then both ends count and it has %i days',
      (startDate, endDate, days) => {
        const count = countDays({ startDate, endDate });

        expect(count).toBe(days);
      },
    );
  });
});
