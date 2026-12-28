// Shared types for the error catalog (kept apart from the groups to avoid import cycles).

import type { ERROR_CODES } from './codes';

export const TEMPLATE_STEPS = ['open_docx', 'load', 'fill', 'format'] as const;

export type TemplateStep = (typeof TEMPLATE_STEPS)[number];

export type TemplateErrorEntry = {
  readonly code: (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
  readonly step: TemplateStep;
  readonly message: string;
  readonly hint: string;
};
