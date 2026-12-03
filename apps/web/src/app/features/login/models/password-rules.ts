import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** NFR-15 and the user pool's password policy (infra/lib/auth.ts). */
export const PASSWORD_MIN_LENGTH = 8;

/** At least 8 characters, with upper case, lower case and a number. Error key: `passwordRules`. */
export const passwordRules: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value: unknown = control.value;
  if (typeof value !== 'string' || value === '') {
    return null;
  }
  const valid =
    value.length >= PASSWORD_MIN_LENGTH &&
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /\d/.test(value);
  return valid ? null : { passwordRules: true };
};

/** The group's `password` and `confirmPassword` controls must match. Error key: `passwordMismatch`. */
export const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const password: unknown = group.get('password')?.value;
  const confirmation: unknown = group.get('confirmPassword')?.value;
  return confirmation === '' || password === confirmation ? null : { passwordMismatch: true };
};

/** The 6-digit code Cognito emails for a password reset. Error key: `resetCode`. */
export const resetCode: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value: unknown = control.value;
  return typeof value !== 'string' || value === '' || /^\d{6}$/.test(value)
    ? null
    : { resetCode: true };
};
