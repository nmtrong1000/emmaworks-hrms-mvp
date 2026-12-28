import PizZip from 'pizzip';
import { templateError } from '@api/common/document-template/errors/template-error';

// Opens a .docx from bytes and checks it before any other module reads it.
// Errors never include file content.

export const MAX_DOCX_BYTES = 10 * 1024 * 1024;
// Limits on the unpacked size. A small .docx can still inflate to a huge size (zip bomb).
export const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
export const MAX_ENTRIES = 1000;

export type OpenOptions = {
  readonly maxUncompressedBytes?: number;
  readonly maxEntries?: number;
};

const OLE_HEADER = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP_HEADER = [0x50, 0x4b, 0x03, 0x04];
const DOCUMENT_PART = 'word/document.xml';
const MACRO_PART = 'word/vbaProject.bin';

export type DocxPackage = {
  readonly zip: PizZip;
  readonly listParts: () => readonly string[];
  readonly readPart: (name: string) => string | undefined;
  readonly writePart: (name: string, content: string) => void;
  readonly generate: () => Uint8Array;
};

function startsWith(bytes: Uint8Array, header: readonly number[]): boolean {
  return header.every((byte, index) => bytes[index] === byte);
}

function checkBytes(bytes: Uint8Array): void {
  if (bytes.length === 0) throw templateError('DOCX_EMPTY');
  if (bytes.length > MAX_DOCX_BYTES) {
    throw templateError('DOCX_TOO_LARGE', {
      expected: `at most ${MAX_DOCX_BYTES} bytes`,
      actual: `${bytes.length} bytes`,
    });
  }
  if (startsWith(bytes, OLE_HEADER)) throw templateError('DOCX_OLD_FORMAT');
  if (!startsWith(bytes, ZIP_HEADER)) throw templateError('DOCX_NOT_ZIP');
}

// Reads the size that the zip header declares. We trust that declared size. A crafted file
// could lie about it, so the limit is only as good as the header. Reading the header avoids
// inflating the part just to measure it.
function declaredSize(file: PizZip.ZipObject): number | undefined {
  const data: unknown = Reflect.get(file, '_data');
  if (typeof data !== 'object' || data === null || !('uncompressedSize' in data)) return undefined;
  return typeof data.uncompressedSize === 'number' ? data.uncompressedSize : undefined;
}

// Checks the entry count and the total unpacked size before any part is read.
// The total uses the declared size from the zip header, which we trust. Only when pizzip
// does not keep that size is the part inflated once to measure it.
function checkZipLimits(zip: PizZip, limits: Required<OpenOptions>): void {
  const entries = Object.values(zip.files);
  if (entries.length > limits.maxEntries) {
    throw templateError('DOCX_TOO_MANY_ENTRIES', {
      expected: `at most ${limits.maxEntries} parts`,
      actual: `${entries.length} parts`,
    });
  }
  let total = 0;
  for (const file of entries) {
    total += declaredSize(file) ?? file.asUint8Array().length;
    if (total > limits.maxUncompressedBytes) {
      throw templateError('DOCX_UNCOMPRESSED_TOO_LARGE', {
        expected: `at most ${limits.maxUncompressedBytes} bytes`,
        actual: `more than ${total} bytes`,
      });
    }
  }
}

function openZip(bytes: Uint8Array): PizZip {
  try {
    return new PizZip(bytes);
  } catch (cause) {
    throw templateError('DOCX_CORRUPT_ZIP', { cause });
  }
}

function wrap(zip: PizZip): DocxPackage {
  return {
    zip,
    listParts: () =>
      Object.entries(zip.files)
        .filter(([, file]) => !file.dir)
        .map(([name]) => name),
    readPart: (name) => zip.file(name)?.asText(),
    // Keep the old entry date when a part is replaced, so the output stays the same run to run.
    writePart: (name, content) => {
      const existing = zip.file(name);
      zip.file(name, content, existing ? { date: existing.date } : {});
    },
    generate: () => zip.generate({ type: 'uint8array', compression: 'DEFLATE' }),
  };
}

export function openDocx(bytes: Uint8Array, options: OpenOptions = {}): DocxPackage {
  checkBytes(bytes);
  const zip = openZip(bytes);
  checkZipLimits(zip, {
    maxUncompressedBytes: options.maxUncompressedBytes ?? MAX_UNCOMPRESSED_BYTES,
    maxEntries: options.maxEntries ?? MAX_ENTRIES,
  });
  if (zip.file(DOCUMENT_PART) === null) {
    throw templateError('DOCX_NO_DOCUMENT', { location: { part: DOCUMENT_PART } });
  }
  if (zip.file(MACRO_PART) !== null) {
    throw templateError('DOCX_MACRO', { location: { part: MACRO_PART } });
  }
  return wrap(zip);
}

// Header and footer parts in Word order: all headers, then all footers, each by number.
export function listHeaderFooterParts(pkg: DocxPackage): readonly string[] {
  const pattern = /^word\/(?<kind>header|footer)(?<number>\d*)\.xml$/;
  const parts = pkg.listParts().flatMap((name) => {
    const groups = pattern.exec(name)?.groups;
    if (groups?.['kind'] === undefined) return [];
    const number = Number(groups['number'] === '' ? '1' : groups['number']);
    return [{ name, rank: groups['kind'] === 'header' ? 0 : 1, number }];
  });
  return [...parts].sort((a, b) => a.rank - b.rank || a.number - b.number).map((part) => part.name);
}

export function listParts(pkg: DocxPackage): readonly string[] {
  return pkg.listParts();
}
