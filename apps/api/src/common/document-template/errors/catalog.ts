// The one lookup for every error of this folder. Each group lives in catalog/.
// Rule: messages and hints never hold data values.

import { DOCX_ERRORS } from './catalog/docx';
import { FILL_ERRORS, FORMAT_ERRORS } from './catalog/fill';
import { LOAD_ERRORS } from './catalog/load';

export { TEMPLATE_STEPS, type TemplateErrorEntry, type TemplateStep } from './types';

// Thrown errors, by step: docx (open_docx), load, fill (+ format).
export const TEMPLATE_ERRORS = {
  ...DOCX_ERRORS,
  ...LOAD_ERRORS,
  ...FILL_ERRORS,
  ...FORMAT_ERRORS,
} as const;

export type TemplateErrorReason = keyof typeof TEMPLATE_ERRORS;
