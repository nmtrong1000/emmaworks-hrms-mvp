import { ERROR_CODES } from '@api/common/document-template/errors/codes';
import type { TemplateErrorEntry } from '@api/common/document-template/errors/types';

// fill step: checking the data and filling the template (thrown, one group).

export const FILL_ERRORS = {
  FILL_NOT_TEMPLATE: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'fill',
    message: 'the template was not made by loadTemplate',
    hint: 'Load the template with loadTemplate before you fill it.',
  },
  FILL_UNKNOWN_KEY: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'fill',
    message: 'data has a key that is not in the catalog',
    hint: 'Use only catalog keys. Run template:catalog to list them.',
  },
  FILL_DERIVED_KEY: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'fill',
    message: 'data has a key that is computed from other keys',
    hint: 'Remove the derived key. Its value comes from its source key.',
  },
  FILL_WRONG_TYPE: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'fill',
    message: 'a value has the wrong type',
    hint: 'Use a string for text and date, a number for money, and male or female for gender.',
  },
  FILL_TAG_NOT_IN_MAP: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'fill',
    message: 'a tag is not in the tag map',
    hint: 'Rebuild the template so its .map.json matches its .template.docx.',
  },
  FILL_TOO_MANY_PLACES: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'fill',
    message: 'the template has more places than the tag map',
    hint: 'Rebuild the template so its .map.json matches its .template.docx.',
  },
} as const satisfies Readonly<Record<string, TemplateErrorEntry>>;

// format step: date and money formatting, called while filling (thrown).

export const FORMAT_ERRORS = {
  FORMAT_BAD_DATE: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'format',
    message: 'date must be YYYY-MM-DD',
    hint: 'Write the date as year-month-day with four digits for the year.',
  },
  FORMAT_IMPOSSIBLE_DATE: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'format',
    message: 'date is not a real calendar date',
    hint: 'Check the day and the month. Use a date that exists.',
  },
  FORMAT_BAD_MONEY: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'format',
    message: 'money must be a non-negative whole number',
    hint: 'Write the amount in VND as a whole number, zero or more, with no decimals.',
  },
} as const satisfies Readonly<Record<string, TemplateErrorEntry>>;
