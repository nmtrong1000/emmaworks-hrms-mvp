import { type ValidatorFn, Validators } from '@angular/forms';
import { readAmount } from '@app/core/i18n/money';

/** Days in steps of half a day, with a comma or a point; the API takes at most 99.5. */
export const HALF_DAYS_PATTERN = /^\d{1,2}([.,][05])?$/;

/** Plain functions, so forms do not pass unbound methods. */
export const required: ValidatorFn = (control) => Validators.required(control);
/** Like `required`, but spaces alone are nothing. */
export const requiredText: ValidatorFn = (control) => {
  const value: unknown = control.value;
  return typeof value === 'string' && value.trim() === '' ? { required: true } : null;
};
/** Angular's email rule plus a dot in the domain, as the API's `IsEmail` asks. */
export const email: ValidatorFn = (control) => {
  const error = Validators.email(control);
  const value: unknown = control.value;
  if (error !== null || typeof value !== 'string' || value === '') {
    return error;
  }
  return value.slice(value.lastIndexOf('@') + 1).includes('.') ? null : { email: true };
};

/** Whole VND above 0, as the API takes it. */
const AMOUNT_PATTERN = /^[1-9]\d{0,11}$/;

export const validateAmount: ValidatorFn = (control) => {
  const value: unknown = control.value;
  return typeof value !== 'string' || value === '' || AMOUNT_PATTERN.test(readAmount(value))
    ? null
    : { amount: true };
};
