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
  describe('when creating', () => {
    it('has none on probation', () => {
      expect(
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.PROBATION,
          officialStartDate: undefined,
          before: null,
        }),
      ).toBeNull();
    });

    it('refuses an official start on probation', () => {
      const code = readCode(() =>
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.PROBATION,
          officialStartDate: '2027-07-15',
          before: null,
        }),
      );
      expect(code).toBe(EmployeesErrorCode.OFFICIAL_START_ON_PROBATION);
    });

    it('takes the start date when none is given', () => {
      expect(
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.INDEFINITE_TERM,
          officialStartDate: undefined,
          before: null,
        }),
      ).toBe(START);
    });

    it('keeps the official start given', () => {
      expect(
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.INDEFINITE_TERM,
          officialStartDate: '2027-06-01',
          before: null,
        }),
      ).toBe('2027-06-01');
    });

    it('refuses an official start before the start date', () => {
      const code = readCode(() =>
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.INDEFINITE_TERM,
          officialStartDate: '2027-05-14',
          before: null,
        }),
      );
      expect(code).toBe(EmployeesErrorCode.OFFICIAL_START_BEFORE_START);
    });
  });

  describe('when updating', () => {
    it('needs the official start to end probation', () => {
      const code = readCode(() =>
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.INDEFINITE_TERM,
          officialStartDate: undefined,
          before: { contractType: ContractType.PROBATION, officialStartDate: null },
        }),
      );
      expect(code).toBe(EmployeesErrorCode.OFFICIAL_START_REQUIRED);
    });

    it('ends probation with the official start given', () => {
      expect(
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.INDEFINITE_TERM,
          officialStartDate: '2027-07-15',
          before: { contractType: ContractType.PROBATION, officialStartDate: null },
        }),
      ).toBe('2027-07-15');
    });

    it('keeps the stored official start when none is given', () => {
      expect(
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.INDEFINITE_TERM,
          officialStartDate: undefined,
          before: { contractType: ContractType.INDEFINITE_TERM, officialStartDate: '2027-06-01' },
        }),
      ).toBe('2027-06-01');
    });

    it('lets an older profile stay without an official start', () => {
      expect(
        resolveOfficialStart({
          startDate: START,
          contractType: ContractType.INDEFINITE_TERM,
          officialStartDate: undefined,
          before: { contractType: ContractType.INDEFINITE_TERM, officialStartDate: null },
        }),
      ).toBeNull();
    });

    it('refuses a later start date than the stored official start', () => {
      const code = readCode(() =>
        resolveOfficialStart({
          startDate: '2027-07-01',
          contractType: ContractType.INDEFINITE_TERM,
          officialStartDate: undefined,
          before: { contractType: ContractType.INDEFINITE_TERM, officialStartDate: '2027-06-01' },
        }),
      );
      expect(code).toBe(EmployeesErrorCode.OFFICIAL_START_BEFORE_START);
    });
  });
});
