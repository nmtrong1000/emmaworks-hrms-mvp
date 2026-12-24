import { BusinessException } from '@api/common/http/http-exception.filter';
import { EmployeesErrorCode } from '@api/modules/employees/employees.errors';

export interface ContractHistory {
  readonly startDate: string;
  readonly officialStartDate: string | null;
  readonly priorDefiniteTerms: number;
}

interface ContractState {
  readonly needsFirstContract: boolean;
  readonly firstContractStart: string | null;
}

/** `before` and `after` are the values saved on the profile, not those of the contracts. */
export function checkContractHistory(
  before: ContractHistory,
  after: ContractHistory,
  state: ContractState,
): void {
  const hasNewHistory =
    before.officialStartDate !== after.officialStartDate ||
    before.priorDefiniteTerms !== after.priorDefiniteTerms;
  if (hasNewHistory && !state.needsFirstContract) {
    throw new BusinessException(
      EmployeesErrorCode.CONTRACT_HISTORY_LOCKED,
      'The contracts of the employee give these values',
    );
  }
  if (!hasNewHistory && before.startDate === after.startDate) {
    return;
  }
  if (after.officialStartDate !== null && after.officialStartDate < after.startDate) {
    throw new BusinessException(
      EmployeesErrorCode.OFFICIAL_START_BEFORE_START,
      'The official start is before the start date',
    );
  }
  if (state.firstContractStart !== null && after.startDate > state.firstContractStart) {
    throw new BusinessException(
      EmployeesErrorCode.START_AFTER_CONTRACT,
      'The first contract starts before the new start date',
    );
  }
}
