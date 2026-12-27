import { templateError } from '@api/common/document-template/errors/template-error';
import { type FieldCatalog, toTagName } from '@api/common/document-template/fields';
import { listHeaderFooterParts, openDocx } from '@api/common/document-template/docx/open-docx';
import { listWordXmlParts, paragraphTexts } from '@api/common/document-template/docx/paragraphs';
import { TAG_END, TAG_START } from './tag-delimiters';
import type { TagEntry, TagMap, TagOccurrence } from '@api/common/document-template/types';

// Check a tagged .docx and its tag map before any fill.
// Messages never include template text or values.

const DOCUMENT_PART = 'word/document.xml';

// Branded: only loadTemplate makes a Template, so fillTemplate cannot skip the checks.
// The symbol is a real runtime value, so fillTemplate can check it (isTemplate). It is not
// exported, so no other module can set it. A plain object does not have it.
const templateBrand: unique symbol = Symbol('template');

export type Template<Catalog extends FieldCatalog = FieldCatalog> = {
  readonly docx: Uint8Array;
  readonly tagMap: TagMap;
  readonly catalog: Catalog;
  readonly [templateBrand]: true;
};

export type LoadTemplateInput<Catalog extends FieldCatalog> = {
  readonly docx: Uint8Array;
  readonly tagMap: unknown;
  // The only fields the template may have.
  readonly catalog: Catalog;
};

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: object, keys: readonly string[]): boolean {
  return (
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key))
  );
}

function isOccurrence(value: unknown): value is TagOccurrence {
  return (
    isRecord(value) &&
    hasExactKeys(value, ['originalText', 'spaceBefore']) &&
    typeof value['originalText'] === 'string' &&
    value['originalText'] !== '' &&
    typeof value['spaceBefore'] === 'boolean'
  );
}

function isTagEntry(value: unknown, catalog: FieldCatalog): value is TagEntry {
  return (
    isRecord(value) &&
    hasExactKeys(value, ['key', 'occurrences']) &&
    typeof value['key'] === 'string' &&
    Object.hasOwn(catalog, value['key']) &&
    Array.isArray(value['occurrences']) &&
    value['occurrences'].length > 0 &&
    value['occurrences'].every(isOccurrence)
  );
}

function isTagMap(value: unknown, catalog: FieldCatalog): value is TagMap {
  return (
    isRecord(value) &&
    hasExactKeys(value, ['version', 'tags']) &&
    value['version'] === 1 &&
    isRecord(value['tags']) &&
    Object.values(value['tags']).every((entry) => isTagEntry(entry, catalog))
  );
}

function escapeRegExp(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const TAG_PATTERN = new RegExp(`${escapeRegExp(TAG_START)}(.*?)${escapeRegExp(TAG_END)}`, 'gu');

function hasDelimiter(text: string): boolean {
  return text.includes(TAG_START) || text.includes(TAG_END);
}

type PartText = { readonly part: string; readonly text: string };

// Text of every w:p in the parts that can hold a tag (body, headers, footers), with the part name.
// A text box has two copies (Choice and Fallback). Both are w:p, so both are counted.
function partTexts(pkg: ReturnType<typeof openDocx>): readonly PartText[] {
  const parts = [DOCUMENT_PART, ...listHeaderFooterParts(pkg)];
  return parts.flatMap((part) => {
    const xml = pkg.readPart(part);
    return xml === undefined ? [] : paragraphTexts(xml).map((text) => ({ part, text }));
  });
}

// docxtemplater also reads footnotes, endnotes, comments and other word parts. Their tags are not
// counted above, so a delimiter there is rejected.
function rejectDelimitersOutsideCountedParts(pkg: ReturnType<typeof openDocx>): void {
  const counted = new Set([DOCUMENT_PART, ...listHeaderFooterParts(pkg)]);
  for (const partName of listWordXmlParts(pkg)) {
    if (counted.has(partName)) continue;
    const xml = pkg.readPart(partName) ?? '';
    if (paragraphTexts(xml).some(hasDelimiter)) {
      throw templateError('LOAD_DELIMITER_OUTSIDE_BODY', { location: { part: partName } });
    }
  }
}

type FoundTag = { readonly count: number; readonly part: string };

// Count of each tag name found in the document, headers and footers, and the first part it is in.
function countDocxTags(pkg: ReturnType<typeof openDocx>): ReadonlyMap<string, FoundTag> {
  const found = new Map<string, FoundTag>();
  for (const { part, text } of partTexts(pkg)) {
    for (const match of text.matchAll(TAG_PATTERN)) {
      const name = match[1];
      const previous = found.get(name);
      found.set(name, { count: (previous?.count ?? 0) + 1, part: previous?.part ?? part });
    }
    const rest = text.replaceAll(TAG_PATTERN, '');
    if (hasDelimiter(rest)) {
      throw templateError('LOAD_UNCLOSED_TAG', { location: { part } });
    }
  }
  return found;
}

export function loadTemplate<Catalog extends FieldCatalog>(
  input: LoadTemplateInput<Catalog>,
): Template<Catalog> {
  const pkg = openDocx(input.docx);

  const { tagMap, catalog } = input;
  if (!isTagMap(tagMap, catalog)) throw templateError('LOAD_TAG_MAP_WRONG_SHAPE');

  for (const [name, entry] of Object.entries(tagMap.tags)) {
    if (toTagName(entry.key) !== name) {
      throw templateError('LOAD_TAG_NAME_MISMATCH');
    }
  }

  rejectDelimitersOutsideCountedParts(pkg);
  const found = countDocxTags(pkg);
  for (const [name, tag] of found) {
    if (!Object.hasOwn(tagMap.tags, name)) {
      throw templateError('LOAD_DOCX_TAG_NOT_IN_MAP', { location: { part: tag.part } });
    }
  }
  for (const [name, entry] of Object.entries(tagMap.tags)) {
    const count = found.get(name)?.count;
    if (count === undefined) {
      throw templateError('LOAD_MAP_TAG_NOT_IN_DOCX', { location: { tagName: name } });
    }
    if (count !== entry.occurrences.length) {
      throw templateError('LOAD_OCCURRENCE_COUNT_MISMATCH', {
        location: { tagName: name },
        expected: `${entry.occurrences.length} places`,
        actual: `${count} places`,
      });
    }
  }

  // The checks above run first, so the brand is set only on a checked template.
  return { docx: input.docx, tagMap, catalog, [templateBrand]: true };
}

// True only for a Template made by loadTemplate. Checks the brand at runtime, because a caller
// can pass any value when the types are not enforced (for example from JavaScript).
export function isTemplate(value: unknown): value is Template {
  return typeof value === 'object' && value !== null && Reflect.get(value, templateBrand) === true;
}
