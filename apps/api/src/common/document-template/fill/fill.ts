import { AppError } from '@api/common/document-template/errors/app-error';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import type {
  FieldCatalog,
  FieldDefinition,
  FieldType,
  FillData,
} from '@api/common/document-template/fields';
import {
  type Gender,
  formatDate,
  formatGender,
  formatMoney,
  formatMoneyWords,
  formatSalutation,
} from './format';
import { templateError } from '@api/common/document-template/errors/template-error';
import { type Template, isTemplate } from '@api/common/document-template/template/load';
import { TAG_END, TAG_START } from '@api/common/document-template/template/tag-delimiters';

// Fill a loaded template with data.
// Same input gives the same bytes. Missing values keep the sample's own text.

export type FillInput<Catalog extends FieldCatalog> = {
  readonly template: Template<Catalog>;
  readonly data: FillData<Catalog>;
};

export type FillResult = {
  readonly docx: Uint8Array;
  readonly missing: readonly string[];
};

// Fixed zip entry date, so the same input always gives the same bytes.
const FIXED_DATE = new Date('2000-01-01T00:00:00Z');

type Fields = ReadonlyMap<string, FieldDefinition>;

// A value that passed the type check of its catalog key.
type Typed =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'date'; readonly iso: string }
  | { readonly kind: 'money'; readonly amount: number }
  | { readonly kind: 'gender'; readonly gender: Gender };

// Checks one raw value against its catalog type. The message has no value.
function typeCheck(key: string, type: FieldType, value: unknown): Typed {
  if (type === 'text' && typeof value === 'string') return { kind: 'text', text: value };
  if (type === 'date' && typeof value === 'string') return { kind: 'date', iso: value };
  if (type === 'money' && typeof value === 'number') return { kind: 'money', amount: value };
  if (type === 'gender' && (value === 'male' || value === 'female')) {
    return { kind: 'gender', gender: value };
  }
  throw templateError('FILL_WRONG_TYPE', {
    location: { key },
    expected: type,
    actual: typeof value,
  });
}

// Keys with a value must be catalog keys, and not derived ones (they are computed).
function checkData(data: object, fields: Fields): ReadonlyMap<string, Typed> {
  const typed = new Map<string, Typed>();
  const entries: [string, unknown][] = Object.entries(data);
  for (const [key, value] of entries) {
    if (value === undefined) continue;
    const field = fields.get(key);
    // The key is not put in the error. A caller may send a value as a key, so it can hold PII.
    if (field === undefined) throw templateError('FILL_UNKNOWN_KEY');
    if (field.source !== undefined) throw templateError('FILL_DERIVED_KEY');
    typed.set(key, typeCheck(key, field.type, value));
  }
  return typed;
}

function display(key: string, value: Typed): string {
  if (value.kind === 'text') return value.text;
  if (value.kind === 'date') return formatDate(value.iso, key);
  if (value.kind === 'money') return formatMoney(value.amount, key);
  return formatGender(value.gender);
}

// The text of a key that is computed from its source key.
function derive(type: FieldType, source: string, from: Typed): string | undefined {
  if (from.kind === 'gender') return formatSalutation(from.gender);
  if (from.kind === 'money') return formatMoneyWords(from.amount, source);
  if (from.kind !== 'date') return undefined;
  const [day, month, year] = formatDate(from.iso, source).split('/');
  if (type === 'date_day') return day;
  return type === 'date_month' ? month : year;
}

// The text for one key, or undefined when it has no value. An empty text counts as missing.
function valueFor(
  key: string,
  fields: Fields,
  typed: ReadonlyMap<string, Typed>,
): string | undefined {
  const field = fields.get(key);
  if (field?.source !== undefined) {
    const from = typed.get(field.source);
    return from === undefined ? undefined : derive(field.type, field.source, from);
  }
  const value = typed.get(key);
  if (value === undefined) return undefined;
  const text = display(key, value);
  return text === '' ? undefined : text;
}

// Writes the parts in the input's zip order, so [Content_Types].xml stays first when it was first.
function repack(rendered: PizZip, inputOrder: readonly string[]): Uint8Array {
  const out = new PizZip();
  const rank = new Map(inputOrder.map((name, index) => [name, index]));
  const names = Object.keys(rendered.files).sort(
    (a, b) => (rank.get(a) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b) ?? Number.MAX_SAFE_INTEGER),
  );
  for (const name of names) {
    const file = rendered.files[name];
    if (file.dir) continue;
    out.file(name, file.asUint8Array(), { binary: true, date: FIXED_DATE });
  }
  return out.generate({ type: 'uint8array', compression: 'DEFLATE' });
}

const MAX_UNWRAP_DEPTH = 8;

// docxtemplater wraps an error thrown inside a tag parser in its own MultiError. Return the first
// AppError inside it, so the caller gets the code, step and reason. Other errors come back as they are.
function unwrapRenderError(error: unknown, depth = 0): unknown {
  if (error instanceof AppError) return error;
  if (depth >= MAX_UNWRAP_DEPTH || typeof error !== 'object' || error === null) return error;
  for (const child of Object.values(error)) {
    const inner = unwrapRenderError(child, depth + 1);
    if (inner instanceof AppError) return inner;
  }
  return error;
}

export function fillTemplate<Catalog extends FieldCatalog>(input: FillInput<Catalog>): FillResult {
  // Runs first: a fake template would skip the load checks, so it is refused before anything else.
  // The message has no data.
  if (!isTemplate(input.template)) {
    throw templateError('FILL_NOT_TEMPLATE');
  }
  const { template } = input;
  const fields: Fields = new Map(Object.entries<FieldDefinition>(template.catalog));
  const typed = checkData(input.data, fields);
  const tags = new Map(Object.entries(template.tagMap.tags));

  // Compute each value once. One tag per key, so each catalog key shows up once in missing.
  const values = new Map<string, string | undefined>();
  const missing: string[] = [];
  for (const [name, entry] of tags) {
    const value = valueFor(entry.key, fields, typed);
    values.set(name, value);
    if (value === undefined) missing.push(entry.key);
  }

  // docxtemplater calls the parser's get once per place, in visit order: headers, then body, then
  // footers (see the docxtemplater file type list). Each get takes the next place of its tag. A
  // missing value returns undefined, and nullGetter then returns that place's original text.
  const visits = new Map<string, number>();
  const lastVisit = new Map<string, number>();
  const zip = new PizZip(template.docx);
  const inputOrder = Object.keys(zip.files);
  const doc = new Docxtemplater(zip, {
    delimiters: { start: TAG_START, end: TAG_END },
    paragraphLoop: true,
    linebreaks: true,
    // Its own logging prints parts of the document.
    errorLogging: false,
    nullGetter: (part) => {
      const name = part.value;
      const index = lastVisit.get(name) ?? 0;
      return tags.get(name)?.occurrences.at(index)?.originalText ?? '';
    },
    parser: (tag: string) => ({
      get: () => {
        const entry = tags.get(tag);
        if (entry === undefined) {
          throw templateError('FILL_TAG_NOT_IN_MAP', { location: { tagName: tag } });
        }
        const index = visits.get(tag) ?? 0;
        visits.set(tag, index + 1);
        lastVisit.set(tag, index);
        const place = entry.occurrences.at(index);
        if (place === undefined) {
          throw templateError('FILL_TOO_MANY_PLACES', { location: { tagName: tag } });
        }
        const value = values.get(tag);
        if (value === undefined) return undefined;
        return place.spaceBefore ? ` ${value}` : value;
      },
    }),
  });
  try {
    doc.render();
  } catch (error) {
    throw unwrapRenderError(error);
  }

  return { docx: repack(doc.getZip(), inputOrder), missing: [...missing].sort() };
}
