import { listBirthdays } from './birthday';

describe('listBirthdays', () => {
  describe('given the weeks of a month', () => {
    it.each([
      ['is inside', '1995-09-15', '2027-08-30', '2027-10-03', ['2027-09-15']],
      ['is the first day', '1995-08-30', '2027-08-30', '2027-10-03', ['2027-08-30']],
      ['is the last day', '1995-10-03', '2027-08-30', '2027-10-03', ['2027-10-03']],
      ['is the day before', '1995-08-29', '2027-08-30', '2027-10-03', []],
      ['is the day after', '1995-10-04', '2027-08-30', '2027-10-03', []],
      ['is in the next year', '1995-01-01', '2027-11-29', '2028-01-02', ['2028-01-01']],
      ['is 29 February in a leap year', '1996-02-29', '2028-01-31', '2028-03-05', ['2028-02-29']],
      ['is 29 February in another year', '1996-02-29', '2027-02-01', '2027-02-28', ['2027-02-28']],
    ])('when the birthday %s, then it is found or not', (_name, born, from, to, expected) => {
      expect(listBirthdays(born, from, to)).toEqual(expected);
    });
  });
});
