import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type EmployeeDocument = Schemas['EmployeeDocumentDto'];
export type DocumentType = Schemas['DocumentType'];
export type DocumentContentType = Schemas['CreateDocumentUploadDto']['contentType'];

export const DOCUMENT_TYPES: readonly DocumentType[] = [
  'LABOUR_CONTRACT',
  'CONTRACT_APPENDIX',
  'ID_CARD_COPY',
  'DEGREE_OR_CERTIFICATE',
  'OTHER',
];

/** The files the API accepts (CreateDocumentUploadDto): content type by extension. */
export const DOCUMENT_CONTENT_TYPES: Readonly<Partial<Record<string, DocumentContentType>>> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

/** For the file picker. */
export const DOCUMENT_ACCEPT = Object.keys(DOCUMENT_CONTENT_TYPES)
  .map((extension) => `.${extension}`)
  .join(',');

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** The content type of an allowed file, by its extension; null for any other file. */
export function getDocumentContentType(fileName: string): DocumentContentType | null {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return fileName.includes('.') ? (DOCUMENT_CONTENT_TYPES[extension] ?? null) : null;
}

/** `2.4 MB`, `820 KB`. */
export function formatFileSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
