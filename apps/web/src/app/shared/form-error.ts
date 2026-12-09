import { type AbstractControl, FormGroup } from '@angular/forms';
import { ApiError } from '@app/core/api/api-error';

/** Errors of the API that belong to one field, though they come without `details`. */
const FIELD_OF_CODE: ReadonlyMap<string, string> = new Map([
  ['EMPLOYEES_NATIONAL_ID_MISMATCH', 'nationalIdNumber'],
  ['EMPLOYEES_NATIONAL_ID_TAKEN', 'nationalIdNumber'],
]);

/** Message of a class-validator rule a field broke; `validation.invalid` for the others. */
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

/** The fields an error of the API is about, with the translation key of each one's message. */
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

/**
 * Puts a `server` error, holding the translation key of its message, on each field of `form` the
 * API refused, so `<mat-error [appServerError]>` shows it under the field until it is edited.
 * Returns the names of the fields marked, in the order the API gave them.
 */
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
