import { type ContractHistory, checkContractHistory } from './contract-history';

const SAVED: ContractHistory = {
  startDate: '2023-04-01',
  officialStartDate: '2023-06-01',
  priorDefiniteTerms: 0,
};
const BEFORE_FIRST = { needsFirstContract: true, firstContractStart: null };
const AFTER_FIRST = { needsFirstContract: false, firstContractStart: '2026-06-01' };

function check(change: Partial<ContractHistory>, state: typeof BEFORE_FIRST | typeof AFTER_FIRST) {
  return () => {
    checkContractHistory(SAVED, { ...SAVED, ...change }, state);
  };
}

describe('AC-14.10 the official start and earlier contracts of an existing employee', () => {
  describe('given no contract is entered yet', () => {
    it.each([
      { officialStartDate: '2023-04-01' },
      { officialStartDate: null },
      { priorDefiniteTerms: 2 },
    ])('when HR enters %j, then it is allowed', (change) => {
      expect(check(change, BEFORE_FIRST)).not.toThrow();
    });

    it('when the start date moves past the official start, then it is refused', () => {
      expect(check({ startDate: '2023-06-02' }, BEFORE_FIRST)).toThrow('before the start date');
    });
  });

  describe('given the first contract starts on 2026-06-01', () => {
    it('when HR changes the earlier contracts, then it is refused', () => {
      expect(check({ priorDefiniteTerms: 1 }, AFTER_FIRST)).toThrow('contracts of the employee');
    });

    it('when nothing changes, then it is allowed', () => {
      expect(check({}, AFTER_FIRST)).not.toThrow();
    });
  });
});
