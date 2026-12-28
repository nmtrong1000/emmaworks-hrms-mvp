// Checks and fills the Word templates that the document-templates tool makes on a developer machine.
// Each kind of document gives its own list of fields.
import type { FieldCatalog } from './fields';
import type { FillInput, FillResult } from './fill/fill';
import type { LoadTemplateInput, Template } from './template/load';

export type { TemplateErrorReason } from './errors/catalog';
export { isTemplateError } from './errors/template-error';
export type { FieldCatalog, FieldValues, FillData } from './fields';
export type { TagMap } from './types';

// The Word libraries are loaded on the first call, so the other routes do not pay for them at a
// cold start.

export async function loadTemplate<Catalog extends FieldCatalog>(
  input: LoadTemplateInput<Catalog>,
): Promise<Template<Catalog>> {
  const module = await import('./template/load.js');
  return module.loadTemplate(input);
}

export async function fillTemplate<Catalog extends FieldCatalog>(
  input: FillInput<Catalog>,
): Promise<FillResult> {
  const module = await import('./fill/fill.js');
  return module.fillTemplate(input);
}
