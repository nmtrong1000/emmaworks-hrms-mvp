import type { AuditChange } from '@api/common/audit-log/audit-log.service';
import type { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatOptionalDay, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { Employee, Prisma } from '@api/generated/prisma/client';
import type { Gender } from '@api/generated/prisma/enums';
import { EmployeesErrorCode } from '@api/modules/employees/employees.errors';
import { isNationalIdOfHolder, maskLastFour } from './national-id';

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

/** The fields that identify and place an employee; none can be cleared. */
export const WORK_FIELDS = ['code', 'fullName', 'workEmail', 'departmentId', 'positionId'] as const;

export const SHIFT_FIELDS = ['shiftId', 'shiftEffectiveFrom'] as const;

export const PROFILE_CHANGE_FIELDS = [
  ...WORK_FIELDS,
  ...PERSONAL_FIELDS,
  'startDate',
  'officialStartDate',
  'priorDefiniteTerms',
  ...SHIFT_FIELDS,
] as const;
export type ProfileChangeField = (typeof PROFILE_CHANGE_FIELDS)[number];

/** Where `proposedValues` holds the contract change; not a field of the profile. */
export const CONTRACT_CHANGE_KEY = 'contractChange';
export const TAX_INSURANCE_CHANGE_KEY = 'taxInsuranceChange';

export const ENCRYPTED_FIELDS: ReadonlySet<string> = new Set<PersonalField>([
  'nationalIdNumber',
  'bankAccountNumber',
]);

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

export type PersonalDetailsChange = Partial<PersonalDetails>;

export interface ProfileChangeValues extends PersonalDetails {
  readonly code: string;
  readonly fullName: string;
  readonly workEmail: string;
  readonly departmentId: string;
  readonly positionId: string;
  readonly startDate: string;
  readonly officialStartDate: string | null;
  /** A whole number as text, like every value of a request. */
  readonly priorDefiniteTerms: string;
  readonly shiftId: string | null;
  /** The first day of a new shift; null for the shift the employee has now. */
  readonly shiftEffectiveFrom: string | null;
}

export type ProfileChange = Partial<ProfileChangeValues>;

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

export function isPersonalField(field: string): field is PersonalField {
  return PERSONAL_FIELDS.some((personal) => personal === field);
}

export function listGivenFields(change: ProfileChange): ProfileChangeField[] {
  return PROFILE_CHANGE_FIELDS.filter((field) => change[field] !== undefined);
}

export function pickPersonalDetails(input: PersonalDetailsChange): PersonalDetailsChange {
  const picked: PersonalDetailsChange = {};
  for (const field of PERSONAL_FIELDS) {
    if (input[field] !== undefined) {
      copyField(picked, input, field);
    }
  }
  return picked;
}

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

export function checkNationalIdFits(after: PersonalDetails): void {
  if (after.nationalIdNumber !== null && !isNationalIdOfHolder(after.nationalIdNumber, after)) {
    throw new BusinessException(
      EmployeesErrorCode.NATIONAL_ID_MISMATCH,
      'The national ID number does not fit the date of birth or gender',
    );
  }
}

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
