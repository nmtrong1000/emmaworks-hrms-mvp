import {
  addDays,
  getLastDayOfMonth,
  getStartOfDay,
  getStartOfNextDay,
  getToday,
  isWeekend,
  listDays,
  subtractYears,
} from './dates';

describe('dates', () => {
  it('reads today in Asia/Ho_Chi_Minh, not UTC', () => {
    expect(getToday(new Date('2032-06-30T17:30:00.000Z'))).toBe('2032-07-01');
    expect(getToday(new Date('2032-06-30T16:59:59.000Z'))).toBe('2032-06-30');
  });

  it('starts a company day at 00:00 Asia/Ho_Chi_Minh', () => {
    expect(getStartOfDay('2027-03-05').toISOString()).toBe('2027-03-04T17:00:00.000Z');
  });

  it('ends a company day at 00:00 Asia/Ho_Chi_Minh of the next day, across a month end', () => {
    expect(getStartOfNextDay('2027-03-05').toISOString()).toBe('2027-03-05T17:00:00.000Z');
    expect(getStartOfNextDay('2028-02-29').toISOString()).toBe('2028-02-29T17:00:00.000Z');
  });

  it.each([
    ['2032-07-01', 5, '2027-07-01'],
    ['2032-07-02', 2, '2030-07-02'],
    ['2028-02-29', 1, '2027-02-28'],
  ])('subtracts years: %s minus %i is %s', (day, years, expected) => {
    expect(subtractYears(day, years)).toBe(expected);
  });

  it('adds days across a month and a leap day', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('lists every day of a range, both ends included', () => {
    expect(listDays('2027-01-30', '2027-02-01')).toEqual([
      '2027-01-30',
      '2027-01-31',
      '2027-02-01',
    ]);
    expect(listDays('2027-02-01', '2027-01-31')).toEqual([]);
  });

  it('knows Saturday and Sunday', () => {
    expect([isWeekend('2027-01-29'), isWeekend('2027-01-30'), isWeekend('2027-01-31')]).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('finds the last day of a month, in February of leap and common years and in December', () => {
    expect(getLastDayOfMonth('2028-02')).toBe('2028-02-29');
    expect(getLastDayOfMonth('2027-02')).toBe('2027-02-28');
    expect(getLastDayOfMonth('2027-04')).toBe('2027-04-30');
    expect(getLastDayOfMonth('2027-12')).toBe('2027-12-31');
  });
});
