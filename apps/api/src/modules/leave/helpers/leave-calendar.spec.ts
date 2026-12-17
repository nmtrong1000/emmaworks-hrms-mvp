import { isCalendarMonth, listMonthWeekDays } from './leave-calendar';

describe('listMonthWeekDays', () => {
  describe('given weeks from Monday to Sunday', () => {
    it.each([
      ['2027-09', 'starts on a Wednesday', '2027-08-30', '2027-10-03', 35],
      ['2027-02', 'is exactly four weeks', '2027-02-01', '2027-02-28', 28],
      ['2027-08', 'starts on a Sunday', '2027-07-26', '2027-09-05', 42],
      ['2027-12', 'ends in the next year', '2027-11-29', '2028-01-02', 35],
    ])('when %s %s, then its weeks run from %s to %s', (month, _name, first, last, count) => {
      const days = listMonthWeekDays(month);

      expect([days[0], days.at(-1), days.length]).toEqual([first, last, count]);
    });
  });
});

describe('isCalendarMonth', () => {
  describe('given today is 2027-09-08', () => {
    it.each([
      ['2025-12', false],
      ['2026-01', true],
      ['2028-12', true],
      ['2029-01', false],
    ])('when the month is %s, then it is on the calendar: %s', (month, expected) => {
      expect(isCalendarMonth(month, '2027-09-08')).toBe(expected);
    });
  });
});
