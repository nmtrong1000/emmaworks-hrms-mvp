import { BusinessException } from '@api/common/http/http-exception.filter';
import { ContractType } from '@api/generated/prisma/enums';
import { EmployeesErrorCode } from '@api/modules/employees/employees.errors';
import { resolveOfficialStart } from './contract';

const START = '2027-05-15';

function readCode(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof BusinessException ? error.code : undefined;
  }
  return undefined;
}

describe('resolveOfficialStart', () => {
  describe('given a new profile', () => {
    const before = null;

    it('when it is on probation with no official start, then it has none', () => {
      const input = {
        startDate: START,
        contractType: ContractType.PROBATION,
        officialStartDate: undefined,
        before,
      };

      const result = resolveOfficialStart(input);

      expect(result).toBeNull();
    });

    it('when it is on probation with an official start, then it is refused', () => {
      const input = {
        startDate: START,
        contractType: ContractType.PROBATION,
        officialStartDate: '2027-07-15',
        before,
      };

      const code = readCode(() => resolveOfficialStart(input));

      expect(code).toBe(EmployeesErrorCode.OFFICIAL_START_ON_PROBATION);
    });

    it('when it has no official start, then the start date is taken', () => {
      const input = {
        startDate: START,
        contractType: ContractType.INDEFINITE_TERM,
        officialStartDate: undefined,
        before,
      };

      const result = resolveOfficialStart(input);

      expect(result).toBe(START);
    });

    it('when an official start is given, then it is kept', () => {
      const input = {
        startDate: START,
        contractType: ContractType.INDEFINITE_TERM,
        officialStartDate: '2027-06-01',
        before,
      };

      const result = resolveOfficialStart(input);

      expect(result).toBe('2027-06-01');
    });

    it('when the official start is before the start date, then it is refused', () => {
      const input = {
        startDate: START,
        contractType: ContractType.INDEFINITE_TERM,
        officialStartDate: '2027-05-14',
        before,
      };

      const code = readCode(() => resolveOfficialStart(input));

      expect(code).toBe(EmployeesErrorCode.OFFICIAL_START_BEFORE_START);
    });
  });

  describe('given a stored profile on probation', () => {
    const before = { contractType: ContractType.PROBATION, officialStartDate: null };

    it('when it ends probation with no official start, then it is refused', () => {
      const input = {
        startDate: START,
        contractType: ContractType.INDEFINITE_TERM,
        officialStartDate: undefined,
        before,
      };

      const code = readCode(() => resolveOfficialStart(input));

      expect(code).toBe(EmployeesErrorCode.OFFICIAL_START_REQUIRED);
    });

    it('when it ends probation with an official start, then that start is taken', () => {
      const input = {
        startDate: START,
        contractType: ContractType.INDEFINITE_TERM,
        officialStartDate: '2027-07-15',
        before,
      };

      const result = resolveOfficialStart(input);

      expect(result).toBe('2027-07-15');
    });
  });

  describe('given a stored profile with an official start of 2027-06-01', () => {
    const before = { contractType: ContractType.INDEFINITE_TERM, officialStartDate: '2027-06-01' };

    it('when no official start is given, then the stored one is kept', () => {
      const input = {
        startDate: START,
        contractType: ContractType.INDEFINITE_TERM,
        officialStartDate: undefined,
        before,
      };

      const result = resolveOfficialStart(input);

      expect(result).toBe('2027-06-01');
    });

    it('when the start date moves after it, then it is refused', () => {
      const input = {
        startDate: '2027-07-01',
        contractType: ContractType.INDEFINITE_TERM,
        officialStartDate: undefined,
        before,
      };

      const code = readCode(() => resolveOfficialStart(input));

      expect(code).toBe(EmployeesErrorCode.OFFICIAL_START_BEFORE_START);
    });
  });

  describe('given an older stored profile without an official start', () => {
    const before = { contractType: ContractType.INDEFINITE_TERM, officialStartDate: null };

    it('when none is given, then it stays without one', () => {
      const input = {
        startDate: START,
        contractType: ContractType.INDEFINITE_TERM,
        officialStartDate: undefined,
        before,
      };

      const result = resolveOfficialStart(input);

      expect(result).toBeNull();
    });
  });
});
