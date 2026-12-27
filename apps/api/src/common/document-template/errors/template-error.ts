import { AppError } from './app-error';
import { TEMPLATE_ERRORS, type TemplateErrorReason } from './catalog';
import type { TemplateStep } from './types';

// The only place that creates an AppError for this package. Every throw calls templateError().
// Rule: never put data values in the message, expected or actual.

// Where it failed. Callers pass these inside `location`; templateError() writes them at the top level.
export const TEMPLATE_LOCATION_KEYS = [
  'file',
  'part',
  'paragraphId',
  'tagName',
  'key',
  'jsonPath',
] as const;

// Every key the error context can hold. Pass this to handleError() as contextAllowlist.
export const TEMPLATE_ERROR_CONTEXT_KEYS = [
  'step',
  'reason',
  'hint',
  ...TEMPLATE_LOCATION_KEYS,
  'expected',
  'actual',
] as const;

export type TemplateErrorLocation = {
  readonly file?: string | undefined;
  readonly part?: string | undefined;
  readonly paragraphId?: string | undefined;
  readonly tagName?: string | undefined;
  readonly key?: string | undefined;
  readonly jsonPath?: string | undefined;
};

// Flat: every value is a string. Only ids, keys, counts, sizes and names.
export type TemplateErrorContext = {
  readonly step: TemplateStep;
  readonly reason: TemplateErrorReason;
  readonly hint: string;
  readonly file?: string | undefined;
  readonly part?: string | undefined;
  readonly paragraphId?: string | undefined;
  readonly tagName?: string | undefined;
  readonly key?: string | undefined;
  readonly jsonPath?: string | undefined;
  readonly expected?: string | undefined;
  readonly actual?: string | undefined;
};

export type TemplateErrorDetails = {
  readonly location?: TemplateErrorLocation | undefined;
  readonly expected?: string | undefined;
  readonly actual?: string | undefined;
  readonly cause?: unknown;
};

// Keeps only the location keys that have a value, in TEMPLATE_LOCATION_KEYS order.
function presentLocation(location: TemplateErrorLocation | undefined): TemplateErrorLocation {
  const out: Record<string, string> = {};
  for (const name of TEMPLATE_LOCATION_KEYS) {
    const value = location?.[name];
    if (value !== undefined) out[name] = value;
  }
  return out;
}

export function templateError(
  reason: TemplateErrorReason,
  details: TemplateErrorDetails = {},
): AppError {
  const entry = TEMPLATE_ERRORS[reason];
  const location = presentLocation(details.location);
  const where = Object.entries(location)
    .map(([name, value]) => `${name}=${value}`)
    .join(' ');
  const context: TemplateErrorContext = {
    step: entry.step,
    reason,
    hint: entry.hint,
    ...location,
    ...(details.expected === undefined ? {} : { expected: details.expected }),
    ...(details.actual === undefined ? {} : { actual: details.actual }),
  };
  const message = `[${entry.step}] ${reason}: ${entry.message}${where === '' ? '' : ` (${where})`}`;
  return new AppError(entry.code, message, {
    cause: details.cause,
    publicMessage: `${entry.message}. ${entry.hint}`,
    context,
  });
}

// True when an error comes from templateError (the context has a step, a reason and a hint).
export function isTemplateError(
  error: unknown,
): error is AppError & { readonly context: TemplateErrorContext } {
  if (!(error instanceof AppError)) return false;
  const { step, reason, hint } = error.context;
  return (
    typeof step === 'string' &&
    typeof reason === 'string' &&
    typeof hint === 'string' &&
    Object.hasOwn(TEMPLATE_ERRORS, reason)
  );
}
