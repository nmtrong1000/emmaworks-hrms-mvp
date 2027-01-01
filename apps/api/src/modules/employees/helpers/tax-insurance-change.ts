import type { ColumnCipher } from '@api/common/crypto/column-cipher';
import type { Prisma } from '@api/generated/prisma/client';
import type { SaveTaxInsuranceDto } from '@api/modules/payroll/dto/tax-insurance.dto';
import { TAX_INSURANCE_CHANGE_KEY } from './personal-details';

/** Encrypted as a whole: it holds the insurance salary. */
export function encryptTaxInsuranceChange(
  { fromMonth, dependants, insuranceSalary }: SaveTaxInsuranceDto,
  cipher: ColumnCipher,
): string {
  return cipher.encrypt(JSON.stringify({ fromMonth, dependants, insuranceSalary }));
}

function isTaxInsuranceChange(value: unknown): value is SaveTaxInsuranceDto {
  return (
    typeof value === 'object' &&
    value !== null &&
    'fromMonth' in value &&
    typeof value.fromMonth === 'string' &&
    'dependants' in value &&
    typeof value.dependants === 'number' &&
    'insuranceSalary' in value &&
    (value.insuranceSalary === null || typeof value.insuranceSalary === 'string')
  );
}

export function readTaxInsuranceChange(
  stored: Prisma.JsonValue,
  cipher: ColumnCipher,
): SaveTaxInsuranceDto | null {
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
    return null;
  }
  const encrypted = stored[TAX_INSURANCE_CHANGE_KEY];
  if (typeof encrypted !== 'string') {
    return null;
  }
  const change: unknown = JSON.parse(cipher.decrypt(encrypted));
  if (!isTaxInsuranceChange(change)) {
    throw new Error('A stored tax and insurance change is malformed');
  }
  return change;
}
