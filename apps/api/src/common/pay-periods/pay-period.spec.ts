import { type CutOff, findPayPeriodOn, getPayPeriod } from './pay-period';

const FROM_APRIL: CutOff[] = [{ fromMonth: '2027-04', cutOffDay: 25 }];

describe('getPayPeriod', () => {
  describe('given no cut-off day was ever set', () => {
    it.each([
      ['2027-03', '2027-03-01', '2027-03-31'],
      ['2028-02', '2028-02-01', '2028-02-29'],
    ])('when the period is %s, then it is the calendar month', (month, from, to) => {
      expect(getPayPeriod(month, [])).toEqual({ month, from, to });
    });
  });

  describe('given day 25 from April 2027, after the end of the month', () => {
    it.each([
      ['2027-03', '2027-03-01', '2027-03-31'],
      ['2027-04', '2027-04-01', '2027-04-25'],
      ['2027-05', '2027-04-26', '2027-05-25'],
      ['2028-01', '2027-12-26', '2028-01-25'],
    ])('when the period is %s, then it runs from %s to %s', (month, from, to) => {
      expect(getPayPeriod(month, FROM_APRIL)).toEqual({ month, from, to });
    });
  });

  describe('given the end of the month from June 2027, after day 25', () => {
    const cutOffs = [...FROM_APRIL, { fromMonth: '2027-06', cutOffDay: null }];

    it('when the period is June, then it is longer than a month', () => {
      expect(getPayPeriod('2027-06', cutOffs)).toEqual({
        month: '2027-06',
        from: '2027-05-26',
        to: '2027-06-30',
      });
    });

    it('when the changes are not in order, then the result is the same', () => {
      expect(getPayPeriod('2027-06', [...cutOffs].reverse()).from).toBe('2027-05-26');
    });
  });
});

describe('findPayPeriodOn', () => {
  describe('given day 25 from April 2027, after the end of the month', () => {
    it.each([
      ['2027-03-31', '2027-03'],
      ['2027-04-01', '2027-04'],
      ['2027-04-25', '2027-04'],
      ['2027-04-26', '2027-05'],
      ['2027-12-31', '2028-01'],
    ])('when the day is %s, then its period is %s', (day, month) => {
      expect(findPayPeriodOn(day, FROM_APRIL).month).toBe(month);
    });
  });
});
