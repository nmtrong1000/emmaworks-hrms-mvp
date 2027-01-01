import { type AbstractControl, FormGroup } from '@angular/forms';
import { ApiError } from '@app/core/api/api-error';

/** Errors of the API that belong to one field, though they come without `details`. */
const FIELD_OF_CODE: ReadonlyMap<string, string> = new Map([
  ['EMPLOYEES_NATIONAL_ID_MISMATCH', 'nationalIdNumber'],
  ['EMPLOYEES_NATIONAL_ID_TAKEN', 'nationalIdNumber'],
  ['EMPLOYEES_START_AFTER_CONTRACT', 'startDate'],
  ['EMPLOYEES_OFFICIAL_START_BEFORE_START', 'officialStartDate'],
  ['CONTRACTS_NUMBER_TAKEN', 'number'],
  ['CONTRACTS_START_ORDER', 'startDate'],
  ['CONTRACTS_BEFORE_EMPLOYMENT', 'startDate'],
  ['CONTRACTS_DEFINITE_TERM_TOO_LONG', 'endDate'],
  ['CONTRACTS_DEFINITE_TERM_LIMIT', 'legalException'],
  ['CONTRACTS_PROBATION_REPEATED', 'type'],
  ['CONTRACTS_PROBATION_TOO_LONG', 'endDate'],
  ['CONTRACTS_OFFICIAL_START_REQUIRED', 'officialStartDate'],
  ['CONTRACTS_APPENDIX_DATE', 'effectiveFrom'],
  ['PAYROLL_CUT_OFF_IN_PAST', 'fromMonth'],
  ['PAYROLL_LAST_RATE_SET', 'effectiveFrom'],
  ['PAYROLL_BEFORE_START_DATE', 'fromMonth'],
]);

const MESSAGE_OF_RULE: ReadonlyMap<string, string> = new Map([
  ['isNotEmpty', 'validation.required'],
  ['isEmail', 'validation.email'],
  ['isDateString', 'validation.date'],
]);

function findControl(group: AbstractControl, name: string): AbstractControl | null {
  if (!(group instanceof FormGroup)) {
    return null;
  }
  for (const [key, control] of Object.entries(group.controls)) {
    const found = key === name ? control : findControl(control, name);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

function listFieldErrors(error: ApiError): [field: string, messageKey: string][] {
  const field = FIELD_OF_CODE.get(error.code);
  if (field !== undefined) {
    return [[field, `errors.${error.code}`]];
  }
  return error.details.map(({ field, code }) => [
    field,
    MESSAGE_OF_RULE.get(code) ?? 'validation.invalid',
  ]);
}

export function markServerErrors(error: unknown, form: AbstractControl): string[] {
  if (!(error instanceof ApiError)) {
    return [];
  }
  const marked: string[] = [];
  for (const [field, messageKey] of listFieldErrors(error)) {
    const control = findControl(form, field);
    if (control === null || marked.includes(field)) {
      continue;
    }
    control.setErrors({ ...control.errors, server: messageKey });
    control.markAsTouched();
    marked.push(field);
  }
  return marked;
}
