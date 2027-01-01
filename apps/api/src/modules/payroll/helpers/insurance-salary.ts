import { getEffectiveEnd, readContractTerms } from '@api/common/contracts/contract-terms';
import type { VERSION_DETAILS } from '@api/common/contracts/contract-terms';
import type { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatDay } from '@api/common/datetime/date';
import type { Prisma } from '@api/generated/prisma/client';

type ContractWithVersions = Prisma.ContractGetPayload<{
  include: { versions: { include: typeof VERSION_DETAILS } };
}>;

/** The contract salary and the allowances that count for insurance; null without a contract that day. */
export function getContractInsuranceSalary(
  contracts: readonly ContractWithVersions[],
  lastWorkingDay: string | null,
  insuredTypeIds: ReadonlySet<string>,
  day: string,
  cipher: ColumnCipher,
): string | null {
  const sorted = [...contracts].sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  const index = sorted.filter(({ startDate }) => formatDay(startDate) <= day).length - 1;
  if (index < 0) {
    return null;
  }
  const end = getEffectiveEnd(sorted[index], sorted[index + 1], lastWorkingDay);
  const version = [...sorted[index].versions]
    .sort((a, b) => a.effectiveFrom.getTime() - b.effectiveFrom.getTime())
    .filter(({ effectiveFrom }) => formatDay(effectiveFrom) <= day)
    .at(-1);
  if (version === undefined || (end !== null && end < day)) {
    return null;
  }
  const { salary, allowances } = readContractTerms(version, cipher);
  const amounts = allowances
    .filter(({ allowanceTypeId }) => insuredTypeIds.has(allowanceTypeId))
    .map(({ amount }) => Number(amount));
  return String(amounts.reduce((sum, amount) => sum + amount, Number(salary)));
}
