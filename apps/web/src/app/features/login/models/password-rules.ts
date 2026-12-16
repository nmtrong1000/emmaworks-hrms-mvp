import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Must match the user pool's password policy. */
export const PASSWORD_MIN_LENGTH = 8;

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

export const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const password: unknown = group.get('password')?.value;
  const confirmation: unknown = group.get('confirmPassword')?.value;
  return confirmation === '' || password === confirmation ? null : { passwordMismatch: true };
};

export const resetCode: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value: unknown = control.value;
  return typeof value !== 'string' || value === '' || /^\d{6}$/.test(value)
    ? null
    : { resetCode: true };
};
