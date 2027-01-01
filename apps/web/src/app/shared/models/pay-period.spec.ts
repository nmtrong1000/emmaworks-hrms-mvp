import { listStartPeriods } from './pay-period';

describe('listStartPeriods', () => {
  describe('given the current period is 2027-04', () => {
    it('when they are listed from 2027-02, then the last is 2028-03', () => {
      const periods = listStartPeriods('2027-02', '2027-04');

      expect(periods.at(0)).toBe('2027-02');
      expect(periods.at(-1)).toBe('2028-03');
      expect(periods).toHaveLength(14);
    });
  });
});
