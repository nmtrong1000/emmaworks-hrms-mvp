import type { ColumnCipher } from '@api/common/crypto/column-cipher';
import { addDays, formatDay, formatOptionalDay, getToday } from '@api/common/datetime/date';
import type { Contract, Employee, Prisma } from '@api/generated/prisma/client';
import { ContractType } from '@api/generated/prisma/enums';

/** What `summarizeContracts` needs of an employee's contracts, for a Prisma `select`. */
export const CONTRACT_SUMMARY_FIELDS = {
  type: true,
  startDate: true,
} as const satisfies Prisma.ContractSelect;

export const VERSION_DETAILS = {
  allowances: {
    include: { allowanceType: { select: { name: true } } },
    orderBy: { allowanceType: { name: 'asc' } },
  },
} as const satisfies Prisma.ContractVersionInclude;

type VersionWithDetails = Prisma.ContractVersionGetPayload<{ include: typeof VERSION_DETAILS }>;

export interface ContractAllowanceTerms {
  readonly allowanceTypeId: string;
  readonly allowanceTypeName: string;
  readonly amount: string;
}

export interface ContractTerms {
  readonly jobTitle: string;
  readonly salary: string;
  readonly allowances: ContractAllowanceTerms[];
}

export interface ContractSummary {
  readonly contractType: ContractType | null;
  readonly officialStartDate: string | null;
  /** The employee was here before the system, and the contract now in effect is not entered yet. */
  readonly needsFirstContract: boolean;
}

/** In the employee's folder, so it is deleted together with the profile. */
export function getSignedCopyKey(employeeId: string, fileId: string): string {
  return `employees/${employeeId}/contracts/${fileId}`;
}

export function readContractTerms(
  version: VersionWithDetails,
  cipher: ColumnCipher,
): ContractTerms {
  return {
    jobTitle: version.jobTitle,
    salary: cipher.decrypt(version.salary),
    allowances: version.allowances.map(({ allowanceTypeId, allowanceType, amount }) => ({
      allowanceTypeId,
      allowanceTypeName: allowanceType.name,
      amount: cipher.decrypt(amount),
    })),
  };
}

/** The last day in fact: as signed, or earlier through a newer contract or a resignation. */
export function getEffectiveEnd(
  contract: Pick<Contract, 'endDate'>,
  next: Pick<Contract, 'startDate'> | undefined,
  lastWorkingDay: string | null,
): string | null {
  const ends = [
    formatOptionalDay(contract.endDate),
    next === undefined ? null : addDays(formatDay(next.startDate), -1),
    lastWorkingDay,
  ].filter((day) => day !== null);
  return ends.length === 0 ? null : ends.reduce((first, day) => (day < first ? day : first));
}

/**
 * A contract that has ended still gives the contract type until a new one starts, and an employee
 * who has resigned keeps the type of their last working day.
 */
export function summarizeContracts(
  employee: Pick<Employee, 'contractType' | 'officialStartDate' | 'lastWorkingDay'>,
  contracts: readonly Pick<Contract, 'type' | 'startDate'>[],
  today: string = getToday(),
): ContractSummary {
  const lastWorkingDay = formatOptionalDay(employee.lastWorkingDay);
  const day = lastWorkingDay !== null && lastWorkingDay < today ? lastWorkingDay : today;
  const started = contracts
    .filter(({ startDate }) => formatDay(startDate) <= day)
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  const official = started.find(({ type }) => type !== ContractType.PROBATION);
  return {
    contractType: started.at(-1)?.type ?? employee.contractType,
    officialStartDate:
      formatOptionalDay(employee.officialStartDate) ??
      formatOptionalDay(official?.startDate ?? null),
    needsFirstContract: employee.contractType !== null && contracts.length === 0,
  };
}
