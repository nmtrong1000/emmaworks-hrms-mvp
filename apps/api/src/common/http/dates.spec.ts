import { getStartOfDay, getStartOfNextDay, getToday, subtractYears } from './dates';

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
});
