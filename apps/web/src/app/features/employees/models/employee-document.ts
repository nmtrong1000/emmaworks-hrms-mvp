import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type EmployeeDocument = Schemas['EmployeeDocumentDto'];
export type DocumentType = Schemas['DocumentType'];
export type DocumentContentType = Schemas['CreateDocumentUploadDto']['contentType'];

/** A file the user picked, before it is uploaded. */
export interface ChosenDocument {
  readonly type: DocumentType;
  readonly file: File;
  readonly contentType: DocumentContentType;
}

/** The most documents that one profile change request adds, and the most it deletes. */
export const MAX_REQUEST_DOCUMENTS = 100;

/** What is left to upload again, and why. */
export interface UploadOutcome {
  readonly failed: readonly ChosenDocument[];
  readonly error: unknown;
}

export const DOCUMENT_CONTENT_TYPES: Readonly<Partial<Record<string, DocumentContentType>>> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

export const DOCUMENT_ACCEPT = Object.keys(DOCUMENT_CONTENT_TYPES)
  .map((extension) => `.${extension}`)
  .join(',');

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export function getDocumentContentType(fileName: string): DocumentContentType | null {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return fileName.includes('.') ? (DOCUMENT_CONTENT_TYPES[extension] ?? null) : null;
}

const PROOF_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];
export const PROOF_ACCEPT = PROOF_EXTENSIONS.map((extension) => `.${extension}`).join(',');

/** The key of what is wrong with the file, by the same rules as the API and S3. */
export function checkProofFile(file: File): string | null {
  const extension = file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase();
  if (!PROOF_EXTENSIONS.includes(extension)) {
    return 'employees.proofs.fileType';
  }
  return file.size > DOCUMENT_MAX_BYTES ? 'validation.fileSize' : null;
}

export function formatFileSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
