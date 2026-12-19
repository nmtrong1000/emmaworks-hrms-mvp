import { formatHours, sumOvertime } from './overtime';

describe('AC-10.04 counted overtime is summed in three groups, in hours with two decimals', () => {
  describe('given overtime on two weekdays, a Saturday and a public holiday', () => {
    const days = [
      { type: 'WORKING_DAY' as const, overtimeMinutes: 60 },
      { type: 'WORKING_DAY' as const, overtimeMinutes: 350 },
      { type: 'REST_DAY' as const, overtimeMinutes: 240 },
      { type: 'DAY_OFF' as const, overtimeMinutes: 90 },
    ];

    it('when it is summed, then each group has its own minutes', () => {
      const totals = sumOvertime(days);

      expect(totals).toEqual({
        weekdayMinutes: 410,
        restDayMinutes: 240,
        publicHolidayMinutes: 90,
      });
    });
  });

  describe('given a total in whole minutes', () => {
    it.each([
      [0, '0.00'],
      [1, '0.02'],
      [60, '1.00'],
      [410, '6.83'],
      [6040, '100.67'],
    ])('when it is %i minutes, then it shows as %s hours', (minutes, hours) => {
      expect(formatHours(minutes)).toBe(hours);
    });
  });
});
