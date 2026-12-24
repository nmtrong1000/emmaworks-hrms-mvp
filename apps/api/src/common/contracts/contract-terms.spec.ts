import { getEffectiveEnd, summarizeContracts } from './contract-terms';

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

const NEW_EMPLOYEE = { contractType: null, officialStartDate: null, lastWorkingDay: null };
const PROBATION = { type: 'PROBATION' as const, startDate: day('2027-01-04') };
const DEFINITE = { type: 'DEFINITE_TERM' as const, startDate: day('2027-03-05') };

describe('AC-14.08 the contracts give the contract type and the official start', () => {
  describe('given a probation from 2027-01-04 and a definite term from 2027-03-05', () => {
    it.each([
      ['2027-01-03', null, null],
      ['2027-01-04', 'PROBATION', null],
      ['2027-03-04', 'PROBATION', null],
      ['2027-03-05', 'DEFINITE_TERM', '2027-03-05'],
    ])('when it is %s, then they are %s and %s', (today, contractType, officialStartDate) => {
      const summary = summarizeContracts(NEW_EMPLOYEE, [DEFINITE, PROBATION], today);

      expect(summary).toEqual({ contractType, officialStartDate, needsFirstContract: false });
    });

    it('when the employee resigned on 2027-03-04, then the type stays that of that day', () => {
      const employee = { ...NEW_EMPLOYEE, lastWorkingDay: day('2027-03-04') };

      const summary = summarizeContracts(employee, [PROBATION, DEFINITE], '2027-06-01');

      expect(summary.contractType).toBe('PROBATION');
    });
  });

  describe('given an existing employee with a contract type and an official start', () => {
    const existing = {
      contractType: 'DEFINITE_TERM' as const,
      officialStartDate: day('2023-06-01'),
      lastWorkingDay: null,
    };

    it('when no contract is entered, then the profile gives both and asks for the first', () => {
      expect(summarizeContracts(existing, [], '2027-06-01')).toEqual({
        contractType: 'DEFINITE_TERM',
        officialStartDate: '2023-06-01',
        needsFirstContract: true,
      });
    });

    it('when a contract is entered, then the official start of the profile stays', () => {
      expect(summarizeContracts(existing, [DEFINITE], '2027-06-01')).toMatchObject({
        officialStartDate: '2023-06-01',
        needsFirstContract: false,
      });
    });
  });
});

describe('AC-14.05 AC-14.11 the day a contract ends in fact', () => {
  describe('given the signed end, the next contract and the last working day', () => {
    it.each([
      ['nothing', null, null, null, null],
      ['only the signed end', '2027-12-31', null, null, '2027-12-31'],
      ['an earlier next contract', '2027-12-31', '2027-06-01', null, '2027-05-31'],
      ['a later next contract', '2027-12-31', '2028-02-01', null, '2027-12-31'],
      ['a resignation', null, null, '2027-08-31', '2027-08-31'],
      ['a resignation after the signed end', '2027-07-31', null, '2027-08-31', '2027-07-31'],
    ])('when there is %s, then the first of them counts', (_what, end, next, last, expected) => {
      const contract = { endDate: end === null ? null : day(end) };
      const nextContract = next === null ? undefined : { startDate: day(next) };

      expect(getEffectiveEnd(contract, nextContract, last)).toBe(expected);
    });
  });
});
