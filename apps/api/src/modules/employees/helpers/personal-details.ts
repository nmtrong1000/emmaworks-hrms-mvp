import type { AuditChange } from '@api/common/audit-log/audit-log.service';
import type { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatOptionalDay, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { Employee, Prisma } from '@api/generated/prisma/client';
import type { ContractType, Gender } from '@api/generated/prisma/enums';
import { EmployeesErrorCode } from '@api/modules/employees/employees.errors';
import { isNationalIdOfHolder, maskLastFour } from './national-id';

/** The fields an employee may ask to change (docs/phases/P4_EMPLOYEE_SELF_SERVICE.md, Open question 1). */
export const PERSONAL_FIELDS = [
  'dateOfBirth',
  'gender',
  'phone',
  'address',
  'nationalIdNumber',
  'nationalIdIssueDate',
  'nationalIdIssuePlace',
  'bankName',
  'bankAccountNumber',
  'bankAccountHolder',
] as const;
export type PersonalField = (typeof PERSONAL_FIELDS)[number];

/** The fields of a change request: the personal fields, and for HR their own contract. */
export const PROFILE_CHANGE_FIELDS = [
  ...PERSONAL_FIELDS,
  'startDate',
  'contractType',
  'officialStartDate',
] as const;
export type ProfileChangeField = (typeof PROFILE_CHANGE_FIELDS)[number];

/** Encrypted in the database (ADR 0017) and masked in the audit log. */
export const ENCRYPTED_FIELDS: ReadonlySet<string> = new Set<PersonalField>([
  'nationalIdNumber',
  'bankAccountNumber',
]);

/** Values as the API reads and writes them: days as `YYYY-MM-DD`, numbers in clear. */
export interface PersonalDetails {
  readonly dateOfBirth: string | null;
  readonly gender: Gender | null;
  readonly phone: string | null;
  readonly address: string | null;
  readonly nationalIdNumber: string | null;
  readonly nationalIdIssueDate: string | null;
  readonly nationalIdIssuePlace: string | null;
  readonly bankName: string | null;
  readonly bankAccountNumber: string | null;
  readonly bankAccountHolder: string | null;
}

/** Some fields to change; a field left out stays as it is. */
export type PersonalDetailsChange = Partial<PersonalDetails>;

/** The values a change request shows and changes; days as `YYYY-MM-DD`. */
export interface ProfileChangeValues extends PersonalDetails {
  readonly startDate: string;
  readonly contractType: ContractType;
  readonly officialStartDate: string | null;
}

export type ProfileChange = Partial<ProfileChangeValues>;

/** The personal details of a profile, decrypted. */
export function readPersonalDetails(employee: Employee, cipher: ColumnCipher): PersonalDetails {
  const decrypt = (value: string | null) => (value === null ? null : cipher.decrypt(value));
  return {
    dateOfBirth: formatOptionalDay(employee.dateOfBirth),
    gender: employee.gender,
    phone: employee.phone,
    address: employee.address,
    nationalIdNumber: decrypt(employee.nationalIdNumber),
    nationalIdIssueDate: formatOptionalDay(employee.nationalIdIssueDate),
    nationalIdIssuePlace: employee.nationalIdIssuePlace,
    bankName: employee.bankName,
    bankAccountNumber: decrypt(employee.bankAccountNumber),
    bankAccountHolder: employee.bankAccountHolder,
  };
}

function copyField(target: ProfileChange, source: ProfileChange, field: ProfileChangeField): void {
  Object.assign(target, { [field]: source[field] });
}

/** The fields a change gives a value for, null included. */
export function listGivenFields(change: ProfileChange): ProfileChangeField[] {
  return PROFILE_CHANGE_FIELDS.filter((field) => change[field] !== undefined);
}

/** Only the personal fields given, out of a request body that may hold others. */
export function pickPersonalDetails(input: PersonalDetailsChange): PersonalDetailsChange {
  const picked: PersonalDetailsChange = {};
  for (const field of PERSONAL_FIELDS) {
    if (input[field] !== undefined) {
      copyField(picked, input, field);
    }
  }
  return picked;
}

/** The fields of `change` whose value differs from `current`. */
export function keepChangedDetails(
  current: ProfileChangeValues,
  change: ProfileChange,
): ProfileChange {
  const changed: ProfileChange = {};
  for (const field of listGivenFields(change)) {
    if (change[field] !== current[field]) {
      copyField(changed, change, field);
    }
  }
  return changed;
}

/**
 * Refuses a national ID number that does not fit the date of birth and gender (step 2 of the check
 * in docs/phases/P4_EMPLOYEE_SELF_SERVICE.md, DESIGN), with the values after the change.
 */
export function checkNationalIdFits(after: PersonalDetails): void {
  if (after.nationalIdNumber !== null && !isNationalIdOfHolder(after.nationalIdNumber, after)) {
    throw new BusinessException(
      EmployeesErrorCode.NATIONAL_ID_MISMATCH,
      'The national ID number does not fit the date of birth or gender',
    );
  }
}

/** The database columns for a change: numbers encrypted, the national ID with its blind index. */
export function toEmployeeColumns(
  change: PersonalDetailsChange,
  cipher: ColumnCipher,
): Pick<Prisma.EmployeeUncheckedCreateInput, PersonalField | 'nationalIdIndex'> {
  const toDay = (value: string | null | undefined) =>
    value === undefined ? undefined : value === null ? null : parseDay(value);
  const encrypt = (value: string | null | undefined) =>
    value === undefined || value === null ? value : cipher.encrypt(value);
  return {
    dateOfBirth: toDay(change.dateOfBirth),
    gender: change.gender,
    phone: change.phone,
    address: change.address,
    nationalIdNumber: encrypt(change.nationalIdNumber),
    nationalIdIndex:
      change.nationalIdNumber === undefined
        ? undefined
        : change.nationalIdNumber === null
          ? null
          : cipher.computeBlindIndex(change.nationalIdNumber),
    nationalIdIssueDate: toDay(change.nationalIdIssueDate),
    nationalIdIssuePlace: change.nationalIdIssuePlace,
    bankName: change.bankName,
    bankAccountNumber: encrypt(change.bankAccountNumber),
    bankAccountHolder: change.bankAccountHolder,
  };
}

/** Audit log changes with the encrypted fields masked to their last 4 digits. */
export function maskAuditChanges(changes: readonly AuditChange[]): AuditChange[] {
  return changes.map((change) =>
    ENCRYPTED_FIELDS.has(change.field)
      ? {
          field: change.field,
          old: maskLastFour(typeof change.old === 'string' ? change.old : null),
          new: maskLastFour(typeof change.new === 'string' ? change.new : null),
        }
      : change,
  );
}
