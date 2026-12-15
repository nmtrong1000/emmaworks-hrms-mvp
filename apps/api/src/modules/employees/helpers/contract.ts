import { BusinessException } from '@api/common/http/http-exception.filter';
import { ContractType } from '@api/generated/prisma/enums';
import { EmployeesErrorCode } from '@api/modules/employees/employees.errors';

/**
 * The official start after a create or update: none on probation, the start date when a
 * contract without probation does not give one, and never before the start date. Ending
 * probation needs it; an older profile without probation may stay without it until HR adds it.
 */
export function resolveOfficialStart(input: {
  readonly startDate: string;
  readonly contractType: ContractType;
  readonly officialStartDate: string | null | undefined;
  /** Null when creating. */
  readonly before: {
    readonly contractType: ContractType;
    readonly officialStartDate: string | null;
  } | null;
}): string | null {
  const given =
    input.officialStartDate === undefined
      ? (input.before?.officialStartDate ?? null)
      : input.officialStartDate;
  if (input.contractType === ContractType.PROBATION) {
    if (given !== null) {
      throw new BusinessException(
        EmployeesErrorCode.OFFICIAL_START_ON_PROBATION,
        'An employee on probation has no official start date',
      );
    }
    return null;
  }
  const endsProbation = input.before?.contractType === ContractType.PROBATION;
  const official = given ?? (input.before === null ? input.startDate : null);
  if (official === null && endsProbation) {
    throw new BusinessException(
      EmployeesErrorCode.OFFICIAL_START_REQUIRED,
      'Ending probation needs the official start date',
    );
  }
  if (official !== null && official < input.startDate) {
    throw new BusinessException(
      EmployeesErrorCode.OFFICIAL_START_BEFORE_START,
      'The official start is before the start date',
    );
  }
  return official;
}
