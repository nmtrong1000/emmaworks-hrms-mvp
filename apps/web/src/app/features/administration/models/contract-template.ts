import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type ContractTemplate = Schemas['ContractTemplateDto'];
export type ContractTemplateKind = Schemas['ContractTemplateKind'];

/** The same rules as CreateTemplateUploadDto in the API. */
export const TEMPLATE_ACCEPT = '.docx';
export const TAG_MAP_ACCEPT = '.json';
const TEMPLATE_MAX_BYTES = 5 * 1024 * 1024;

/** The translation key of why the file cannot be a template; null when it can. */
export function findTemplateFileError({ name, size }: File): string | null {
  if (!name.toLowerCase().endsWith(TEMPLATE_ACCEPT)) {
    return 'administration.templates.fileType';
  }
  return size > TEMPLATE_MAX_BYTES ? 'administration.templates.fileSize' : null;
}

/** Named after its Word file: `probation.template.docx` gives `probation.map.json`. */
export function getTagMapFileName(wordFileName: string): string {
  return `${wordFileName.replace(/(\.template)?\.docx$/i, '')}.map.json`;
}

/** The content of the `.map.json` file; null when it is not a JSON object. The API checks the rest. */
export function parseTagMap(text: string): object | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
