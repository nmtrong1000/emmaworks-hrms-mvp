import { ERROR_CODES } from '@api/common/document-template/errors/codes';
import type { TemplateErrorEntry } from '@api/common/document-template/errors/types';

// Errors for load step: checking the tagged .docx and its tag map.

export const LOAD_ERRORS = {
  LOAD_TAG_MAP_WRONG_SHAPE: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'load',
    message: 'the tag map has the wrong shape',
    hint: 'Use the .map.json from template:build. Do not edit it by hand.',
  },
  LOAD_TAG_NAME_MISMATCH: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'load',
    message: 'a tag name does not match its catalog key',
    hint: 'Rebuild the template with template:build.',
  },
  LOAD_DELIMITER_OUTSIDE_BODY: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'load',
    message: 'a part outside the body, headers and footers has a tag delimiter',
    hint: 'Remove the tag delimiters from that part, such as footnotes or comments.',
  },
  LOAD_UNCLOSED_TAG: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'load',
    message: 'a tag delimiter is not closed',
    hint: 'Each start delimiter needs an end delimiter. Rebuild the template with template:build.',
  },
  LOAD_DOCX_TAG_NOT_IN_MAP: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'load',
    message: 'the template has a tag that is not in the tag map',
    hint: 'Rebuild the template so its .template.docx and .map.json match.',
  },
  LOAD_MAP_TAG_NOT_IN_DOCX: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'load',
    message: 'the tag map has a tag that is not in the template',
    hint: 'Rebuild the template so its .template.docx and .map.json match.',
  },
  LOAD_OCCURRENCE_COUNT_MISMATCH: {
    code: ERROR_CODES.VALIDATION_FAILED,
    step: 'load',
    message: 'a tag does not have the same number of places as the tag map',
    hint: 'Rebuild the template. Do not edit the .template.docx by hand.',
  },
} as const satisfies Readonly<Record<string, TemplateErrorEntry>>;
