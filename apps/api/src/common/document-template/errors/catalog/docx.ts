import { ERROR_CODES } from '@api/common/document-template/errors/codes';
import type { TemplateErrorEntry } from '@api/common/document-template/errors/types';

// Errors for open_docx: opening and checking the .docx file.

export const DOCX_ERRORS = {
  DOCX_EMPTY: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the file is empty',
    hint: 'Choose a .docx file that has content.',
  },
  DOCX_TOO_LARGE: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the file is larger than the size limit',
    hint: 'Use a .docx file of 10 MB or less.',
  },
  DOCX_UNCOMPRESSED_TOO_LARGE: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the unpacked file is larger than the size limit',
    hint: 'Remove large images from the file, save it again in Word, then try again.',
  },
  DOCX_TOO_MANY_ENTRIES: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the .docx file has too many parts',
    hint: 'Save the file again in Word. Remove any extra embedded files.',
  },
  DOCX_OLD_FORMAT: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the file is an old .doc or is password-protected',
    hint: 'Open the file in Word, remove the password, and save it as .docx.',
  },
  DOCX_NOT_ZIP: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the file is not a .docx file',
    hint: 'Save the file as .docx in Word or Google Docs.',
  },
  DOCX_CORRUPT_ZIP: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the .docx zip could not be read',
    hint: 'The file may be damaged. Save it again from Word.',
  },
  DOCX_NO_DOCUMENT: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the .docx file has no document part',
    hint: 'The file may be damaged or not a Word document. Save it again from Word.',
  },
  DOCX_MACRO: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'open_docx',
    message: 'the .docx file contains macros',
    hint: 'Remove the macros in Word, then save the file as .docx again.',
  },
} as const satisfies Readonly<Record<string, TemplateErrorEntry>>;
