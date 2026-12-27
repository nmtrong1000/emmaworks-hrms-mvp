import PizZip from 'pizzip';

const NAMESPACE = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const WORD_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

export const DOCX = `${WORD_TYPE}.document`;

function escapeXml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
}

/** One paragraph; each piece is a run of its own, as Word splits a text it has checked. */
function buildParagraph(pieces: readonly string[]): string {
  const runs = pieces.map(
    (piece) => `<w:r><w:t xml:space="preserve">${escapeXml(piece)}</w:t></w:r>`,
  );
  return `<w:p>${runs.join('')}</w:p>`;
}

/** A Word file with a header and one paragraph for each line. */
export function buildDocx(
  lines: readonly (string | readonly string[])[],
  header = 'HỢP ĐỒNG',
): Buffer {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0"?><Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="${WORD_TYPE}.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="${WORD_TYPE}.header+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0"?><Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file('word/header1.xml', `<w:hdr ${NAMESPACE}>${buildParagraph([header])}</w:hdr>`);
  const body = lines.map((line) => buildParagraph(typeof line === 'string' ? [line] : line));
  zip.file(
    'word/document.xml',
    `<w:document ${NAMESPACE}><w:body>${body.join('')}</w:body></w:document>`,
  );
  return zip.generate({ type: 'nodebuffer' });
}

/** The text of the header, then of each paragraph; a line break inside a paragraph is `\n`. */
export function readDocx(content: Buffer): string[] {
  const zip = new PizZip(content);
  return ['word/header1.xml', 'word/document.xml'].flatMap((name) => {
    const xml = zip.file(name)?.asText() ?? '';
    return [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gs)].map(([, paragraph]) =>
      paragraph
        .replace(/<w:br\/>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replaceAll('&lt;', '<')
        .replaceAll('&amp;', '&'),
    );
  });
}

/** What stands in each blank of the forms of `buildTemplate`. */
export const DOTS = '………';

export interface TestTagMap {
  readonly version: 1;
  readonly tags: Record<
    string,
    { key: string; occurrences: { originalText: string; spaceBefore: boolean }[] }
  >;
}

/**
 * The two files the document-templates tool makes. A tag is written `[employee.full_name]`; a line
 * in an array is split into two runs in its middle, as Word does.
 */
export function buildTemplate(
  lines: readonly (string | readonly string[])[],
  header?: string,
): { content: Buffer; tagMap: TestTagMap } {
  const tags: TestTagMap['tags'] = {};
  const write = (text: string) =>
    text.replace(/\[([a-z_.]+)\]/g, (_tag, key: string) => {
      const name = key.replaceAll('.', '__');
      tags[name] ??= { key, occurrences: [] };
      tags[name].occurrences.push({ originalText: DOTS, spaceBefore: false });
      return `@{{${name}}}`;
    });
  const written = lines.map((line) => {
    if (typeof line === 'string') {
      return write(line);
    }
    const text = write(line.join(''));
    const middle = Math.floor(text.length / 2);
    return [text.slice(0, middle), text.slice(middle)];
  });
  return {
    content: buildDocx(written, header === undefined ? undefined : write(header)),
    tagMap: { version: 1, tags },
  };
}
