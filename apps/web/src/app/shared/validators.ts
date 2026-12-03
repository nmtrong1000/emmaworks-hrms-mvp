import { type ValidatorFn, Validators } from '@angular/forms';

/**
 * Angular's built-in validators as plain functions, so forms do not pass unbound methods.
 * Messages: `validation.<error key>`.
 */
export const required: ValidatorFn = (control) => Validators.required(control);
export const email: ValidatorFn = (control) => Validators.email(control);
