import { findEntry } from './tax-insurance';

describe('AC-16.05 the dependants and insurance salary of a period', () => {
  describe('given 1 dependant from March and 2 with 20,000,000 from June', () => {
    const entries = [
      { fromMonth: '2027-06', dependants: 2, insuranceSalary: '20000000' },
      { fromMonth: '2027-03', dependants: 1, insuranceSalary: null },
    ];

    it.each([
      ['2027-02', 0, null],
      ['2027-03', 1, null],
      ['2027-05', 1, null],
      ['2027-07', 2, '20000000'],
    ])(
      'when the period is %s, then it has %s and the amount %s',
      (month, dependants, insuranceSalary) => {
        expect(findEntry(entries, month)).toEqual({ dependants, insuranceSalary });
      },
    );
  });
});
