import { BusinessException } from '@api/common/http/http-exception.filter';
import { RequestValidationException } from '@api/common/http/validation';
import {
  type ContractConditions,
  type LimitedContract,
  checkContractFields,
  checkContractHistory,
  checkDefiniteTermLength,
  checkProbationLength,
} from './contract-rules';

const DEFINITE: ContractConditions = {
  type: 'DEFINITE_TERM',
  startDate: '2027-03-05',
  endDate: '2028-03-04',
  probationJobGroup: null,
  legalException: null,
};
const PROBATION: ContractConditions = {
  type: 'PROBATION',
  startDate: '2027-01-04',
  endDate: '2027-01-11',
  probationJobGroup: 'OTHER',
  legalException: null,
};

function definite(startDate: string, legalException: LimitedContract['legalException'] = null) {
  return { type: 'DEFINITE_TERM' as const, startDate, legalException };
}

describe('AC-14.01 each contract type has its own fields', () => {
  describe('given a valid contract', () => {
    it.each([
      ['a definite term without an end', { ...DEFINITE, endDate: null }],
      ['an end before the start', { ...DEFINITE, endDate: '2027-03-04' }],
      ['an indefinite term with an end', { ...DEFINITE, type: 'INDEFINITE_TERM' as const }],
      ['a definite term with a job group', { ...DEFINITE, probationJobGroup: 'OTHER' as const }],
      ['a probation without a job group', { ...PROBATION, probationJobGroup: null }],
      ['a probation with an exception', { ...PROBATION, legalException: 'OLDER_WORKER' as const }],
    ])('when it becomes %s, then it is refused', (_what, form) => {
      expect(() => {
        checkContractFields(form, null);
      }).toThrow(RequestValidationException);
    });

    it('when an old probation without a job group keeps its dates, then none is needed', () => {
      expect(() => {
        const old = { ...PROBATION, probationJobGroup: null };
        checkContractFields(old, old);
      }).not.toThrow();
    });
  });
});

describe('AC-14.03 the definite-term limits', () => {
  describe('given a definite term from 2027-03-05', () => {
    it.each(['2030-03-04', '2028-03-04'])('when it ends on %s, then it is allowed', (endDate) => {
      expect(() => {
        checkDefiniteTermLength({ ...DEFINITE, endDate });
      }).not.toThrow();
    });

    it('when it ends on 2030-03-05, then it is too long', () => {
      expect(() => {
        checkDefiniteTermLength({ ...DEFINITE, endDate: '2030-03-05' });
      }).toThrow(BusinessException);
    });
  });

  describe('given definite terms in 2027 and 2028', () => {
    const two = [definite('2028-01-01'), definite('2027-01-01')];

    it('when there is no other, then they are allowed', () => {
      expect(() => {
        checkContractHistory(two, 0);
      }).not.toThrow();
    });

    it('when one was signed before the system, then the second is over the limit', () => {
      expect(() => {
        checkContractHistory(two, 1);
      }).toThrow(BusinessException);
    });

    it('when a third has a legal exception, then it is allowed', () => {
      expect(() => {
        checkContractHistory([definite('2029-01-01', 'OLDER_WORKER'), ...two], 0);
      }).not.toThrow();
    });

    it('when one with a legal exception comes first, then it still counts for the later ones', () => {
      expect(() => {
        checkContractHistory([definite('2026-01-01', 'OLDER_WORKER'), ...two], 0);
      }).toThrow(BusinessException);
    });
  });
});

describe('AC-14.04 the probation limits', () => {
  describe('given a probation of the group “other”', () => {
    it.each([
      [6, true],
      [7, false],
    ])('when it has %i working days, then allowed is %s', async (days, isAllowed) => {
      const check = checkProbationLength(PROBATION, () => Promise.resolve(days));

      await (isAllowed
        ? expect(check).resolves.toBeUndefined()
        : expect(check).rejects.toThrow(BusinessException));
    });

    it('when it lasts years, then it is refused without counting', async () => {
      const countWorkingDays = jest.fn<Promise<number>, [string, string]>();

      await expect(
        checkProbationLength({ ...PROBATION, endDate: '2037-01-04' }, countWorkingDays),
      ).rejects.toThrow(BusinessException);
      expect(countWorkingDays).not.toHaveBeenCalled();
    });
  });
});
