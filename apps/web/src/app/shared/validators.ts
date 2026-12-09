import { type ValidatorFn, Validators } from '@angular/forms';

/**
 * Angular's built-in validators as plain functions, so forms do not pass unbound methods.
 * Messages: `validation.<error key>`.
 */
export const required: ValidatorFn = (control) => Validators.required(control);
/** Angular's email rule plus a dot in the domain, as the API's `IsEmail` asks. */
export const email: ValidatorFn = (control) => {
  const error = Validators.email(control);
  const value: unknown = control.value;
  if (error !== null || typeof value !== 'string' || value === '') {
    return error;
  }
  return value.slice(value.lastIndexOf('@') + 1).includes('.') ? null : { email: true };
};
