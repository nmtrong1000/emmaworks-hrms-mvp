import { addDays, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { RequestValidationException } from '@api/common/http/validation';
import {
  type ContractException,
  ContractType,
  ProbationJobGroup,
} from '@api/generated/prisma/enums';
import { ContractsErrorCode } from '@api/modules/contracts/contracts.errors';

export const PROBATION_MAX_WORKING_DAYS = 6;

const PROBATION_MAX_DAYS: Readonly<Record<Exclude<ProbationJobGroup, 'OTHER'>, number>> = {
  ENTERPRISE_MANAGER: 180,
  COLLEGE_LEVEL: 60,
  INTERMEDIATE_LEVEL: 30,
};
const DEFINITE_TERM_MAX_MONTHS = 36;
const DEFINITE_TERM_MAX_CONTRACTS = 2;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ContractDates {
  readonly type: ContractType;
  readonly startDate: string;
  readonly endDate: string | null;
}

export interface ContractConditions extends ContractDates {
  readonly probationJobGroup: ProbationJobGroup | null;
  readonly legalException: ContractException | null;
}

export type LimitedContract = Pick<ContractConditions, 'type' | 'startDate' | 'legalException'>;

/** `before` is the contract an edit changes. An old probation without a job group needs one only for new dates. */
export function checkContractFields(
  form: ContractConditions,
  before: ContractConditions | null,
): void {
  const isProbation = form.type === ContractType.PROBATION;
  const needsJobGroup =
    before?.type !== form.type ||
    before.probationJobGroup !== null ||
    before.startDate !== form.startDate ||
    before.endDate !== form.endDate;
  const details = [
    ...(form.type === ContractType.INDEFINITE_TERM && form.endDate !== null
      ? [{ field: 'endDate', code: 'isEmpty' }]
      : []),
    ...(form.type !== ContractType.INDEFINITE_TERM && form.endDate === null
      ? [{ field: 'endDate', code: 'isNotEmpty' }]
      : []),
    ...(form.endDate !== null && form.endDate < form.startDate
      ? [{ field: 'endDate', code: 'minDate' }]
      : []),
    ...(isProbation && needsJobGroup && !form.probationJobGroup
      ? [{ field: 'probationJobGroup', code: 'isNotEmpty' }]
      : []),
    ...(!isProbation && form.probationJobGroup
      ? [{ field: 'probationJobGroup', code: 'isEmpty' }]
      : []),
    ...(form.type !== ContractType.DEFINITE_TERM && form.legalException !== null
      ? [{ field: 'legalException', code: 'isEmpty' }]
      : []),
  ];
  if (details.length > 0) {
    throw new RequestValidationException(details);
  }
}

function getLastDayAfterMonths(startDate: string, months: number): string {
  const end = parseDay(startDate);
  end.setUTCMonth(end.getUTCMonth() + months);
  return addDays(end.toISOString().slice(0, 10), -1);
}

export function checkDefiniteTermLength(form: ContractConditions): void {
  if (
    form.type === ContractType.DEFINITE_TERM &&
    form.legalException === null &&
    form.endDate !== null &&
    form.endDate > getLastDayAfterMonths(form.startDate, DEFINITE_TERM_MAX_MONTHS)
  ) {
    throw new BusinessException(
      ContractsErrorCode.DEFINITE_TERM_TOO_LONG,
      'A definite-term contract lasts at most 36 months',
    );
  }
}

/** `contracts` are all contracts of the employee as they will be. */
export function checkContractHistory(
  contracts: readonly LimitedContract[],
  priorDefiniteTerms: number,
): void {
  if (contracts.filter(({ type }) => type === ContractType.PROBATION).length > 1) {
    throw new BusinessException(
      ContractsErrorCode.PROBATION_REPEATED,
      'The employee already has a probation contract',
    );
  }
  const isOverLimit = [...contracts]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .filter(({ type }) => type === ContractType.DEFINITE_TERM)
    .some(
      ({ legalException }, index) =>
        legalException === null && priorDefiniteTerms + index + 1 > DEFINITE_TERM_MAX_CONTRACTS,
    );
  if (isOverLimit) {
    throw new BusinessException(
      ContractsErrorCode.DEFINITE_TERM_LIMIT,
      'At most 2 definite-term contracts may be signed',
    );
  }
}

/** `countWorkingDays` is called only for the job group whose limit is in working days. */
export async function checkProbationLength(
  form: ContractConditions,
  countWorkingDays: (from: string, to: string) => Promise<number>,
): Promise<void> {
  const { probationJobGroup, startDate, endDate } = form;
  if (form.type !== ContractType.PROBATION || !probationJobGroup || endDate === null) {
    return;
  }
  const days =
    (parseDay(endDate).getTime() - parseDay(startDate).getTime()) / MILLISECONDS_PER_DAY + 1;
  const isTooLong =
    probationJobGroup === ProbationJobGroup.OTHER
      ? // No week without a working day is that long, so years need not be counted.
        days > 60 || (await countWorkingDays(startDate, endDate)) > PROBATION_MAX_WORKING_DAYS
      : days > PROBATION_MAX_DAYS[probationJobGroup];
  if (isTooLong) {
    throw new BusinessException(
      ContractsErrorCode.PROBATION_TOO_LONG,
      'The probation is longer than the job group allows',
    );
  }
}
