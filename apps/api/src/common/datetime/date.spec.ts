import {
  addDays,
  getLastDayOfMonth,
  getMonthAfter,
  getMonthBefore,
  getStartOfDay,
  getStartOfNextDay,
  getToday,
  isWeekend,
  listDays,
  subtractYears,
} from './date';

describe('getToday', () => {
  describe('given the company is in Vietnam, at UTC+7', () => {
    it.each([
      ['2032-06-30T17:30:00.000Z', '2032-07-01', 'the next day in Vietnam'],
      ['2032-06-30T16:59:59.000Z', '2032-06-30', 'the same day in Vietnam'],
    ])('when the moment is %s, then today is %s, %s', (moment, day) => {
      const today = getToday(new Date(moment));

      expect(today).toBe(day);
    });
  });
});

describe('getStartOfDay', () => {
  describe('given the company is in Vietnam, at UTC+7', () => {
    it('when a day starts, then it is 00:00 in Vietnam', () => {
      const start = getStartOfDay('2027-03-05');

      expect(start.toISOString()).toBe('2027-03-04T17:00:00.000Z');
    });
  });
});

describe('getStartOfNextDay', () => {
  describe('given the company is in Vietnam, at UTC+7', () => {
    it.each([
      ['2027-03-05', '2027-03-05T17:00:00.000Z'],
      ['2028-02-29', '2028-02-29T17:00:00.000Z'],
    ])('when %s ends, then it is 00:00 of the next day in Vietnam', (day, end) => {
      const result = getStartOfNextDay(day);

      expect(result.toISOString()).toBe(end);
    });
  });
});

describe('subtractYears', () => {
  describe('given a day in yyyy-MM-dd, 29 February included', () => {
    it.each([
      ['2032-07-01', 5, '2027-07-01'],
      ['2032-07-02', 2, '2030-07-02'],
      ['2028-02-29', 1, '2027-02-28'],
    ])('when %i years are taken from %s, then the day is %s', (day, years, expected) => {
      const result = subtractYears(day, years);

      expect(result).toBe(expected);
    });
  });
});

describe('addDays', () => {
  describe('given a day in yyyy-MM-dd', () => {
    it.each([
      ['2028-02-28', 1, '2028-02-29'],
      ['2027-03-01', -1, '2027-02-28'],
    ])('when %s moves by %i days, then the day is %s', (day, days, expected) => {
      const result = addDays(day, days);

      expect(result).toBe(expected);
    });
  });
});

describe('listDays', () => {
  describe('given a start and an end day in yyyy-MM-dd', () => {
    it('when a range crosses a month end, then every day is listed, both ends included', () => {
      const days = listDays('2027-01-30', '2027-02-01');

      expect(days).toEqual(['2027-01-30', '2027-01-31', '2027-02-01']);
    });

    it('when the end is before the start, then nothing is listed', () => {
      const days = listDays('2027-02-01', '2027-01-31');

      expect(days).toEqual([]);
    });
  });
});

describe('isWeekend', () => {
  describe('given a day at the end of January 2027', () => {
    it.each([
      ['Friday 2027-01-29', '2027-01-29', false],
      ['Saturday 2027-01-30', '2027-01-30', true],
      ['Sunday 2027-01-31', '2027-01-31', true],
    ])('when the day is %s, then it is a weekend: %s', (_day, day, weekend) => {
      const result = isWeekend(day);

      expect(result).toBe(weekend);
    });
  });
});

describe('getLastDayOfMonth', () => {
  describe('given a month in yyyy-MM, leap years included', () => {
    it.each([
      ['2028-02', '2028-02-29'],
      ['2027-02', '2027-02-28'],
      ['2027-04', '2027-04-30'],
      ['2027-12', '2027-12-31'],
    ])('when the month is %s, then it ends on %s', (month, day) => {
      const result = getLastDayOfMonth(month);

      expect(result).toBe(day);
    });
  });
});

describe('getMonthBefore', () => {
  describe('given a month in yyyy-MM', () => {
    it.each([
      ['2027-03', '2027-02'],
      ['2027-01', '2026-12'],
    ])('when the month is %s, then the one before it is %s', (month, expected) => {
      const before = getMonthBefore(month);

      expect(before).toBe(expected);
    });
  });
});

describe('getMonthAfter', () => {
  describe('given a month in yyyy-MM', () => {
    it.each([
      ['2027-01', '2027-02'],
      ['2027-12', '2028-01'],
    ])('when the month is %s, then the one after it is %s', (month, expected) => {
      const after = getMonthAfter(month);

      expect(after).toBe(expected);
    });
  });
});
