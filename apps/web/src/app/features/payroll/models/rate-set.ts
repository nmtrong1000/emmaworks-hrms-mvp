import type { ValidatorFn } from '@angular/forms';
import type { components } from '@app/core/api/schema';
import { readAmount } from '@app/core/i18n/money';
import { DEFAULT_LANGUAGE, type Language } from '@app/core/i18n/translation-loader';

type Schemas = components['schemas'];

export type RateSet = Schemas['RateSetDto'];
export type SaveRateSet = Schemas['SaveRateSetDto'];

export const MAX_BRACKETS = 10;

export const EMPLOYEE_RATES = [
  'employeeSocialRate',
  'employeeHealthRate',
  'employeeUnemploymentRate',
] as const satisfies readonly (keyof SaveRateSet)[];
export const EMPLOYER_RATES = [
  'employerSocialRate',
  'employerHealthRate',
  'employerUnemploymentRate',
  'unionFeeRate',
] as const satisfies readonly (keyof SaveRateSet)[];

/** The same rules as SaveRateSetDto in the API. */
const RATE_PATTERN = /^(100|[1-9]?\d(\.\d{1,2})?)$/;
const AMOUNT_PATTERN = /^(0|[1-9]\d{0,11})$/;

/** With a comma or a point: "17,5" is 17.5. */
export function readRate(text: string): string {
  return text.trim().replace(',', '.');
}

export function formatRate(rate: string | number, language: Language): string {
  return `${language === DEFAULT_LANGUAGE ? String(rate).replace('.', ',') : String(rate)}%`;
}

export function sumRates(rates: readonly string[]): number {
  return Number(rates.reduce((sum, rate) => sum + Number(rate), 0).toFixed(2));
}

export const validateRate: ValidatorFn = (control) => {
  const value: unknown = control.value;
  return typeof value !== 'string' || value === '' || RATE_PATTERN.test(readRate(value))
    ? null
    : { rate: true };
};

export const validateAmountOrZero: ValidatorFn = (control) => {
  const value: unknown = control.value;
  return typeof value !== 'string' || value === '' || AMOUNT_PATTERN.test(readAmount(value))
    ? null
    : { amount: true };
};

/** The index of the first bracket that does not go above the one before; -1 without one. */
export function findBracketOutOfOrder(upTos: readonly string[]): number {
  return upTos.findIndex(
    (upTo, index) =>
      Number(readAmount(upTo)) <= (index === 0 ? 0 : Number(readAmount(upTos[index - 1]))),
  );
}
