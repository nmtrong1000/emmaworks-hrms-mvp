import { findTemplateFileError, getTagMapFileName, parseTagMap } from './contract-template';

const MEGABYTE = 1024 * 1024;

function createFile(name: string, size: number): File {
  const file = new File([''], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('AC-15.02 only a Word file is a template', () => {
  describe('given Admin picks a file for a template', () => {
    it.each([
      ['thu-viec.docx', 5 * MEGABYTE, null],
      ['THU-VIEC.DOCX', 1, null],
      ['thu-viec.pdf', 1, 'administration.templates.fileType'],
      ['thu-viec.doc', 1, 'administration.templates.fileType'],
      ['docx', 1, 'administration.templates.fileType'],
      ['thu-viec.docx', 5 * MEGABYTE + 1, 'administration.templates.fileSize'],
    ])('when it is %s of %i bytes, then the reason to refuse it is %s', (name, size, reason) => {
      expect(findTemplateFileError(createFile(name, size))).toBe(reason);
    });
  });
});

describe('AC-15.03 the tag map is a JSON object', () => {
  describe('given Admin picks a file for the tag map', () => {
    it('when it is a JSON object, then it is read', () => {
      expect(parseTagMap('{"version":1,"tags":{}}')).toEqual({ version: 1, tags: {} });
    });

    it.each(['', 'PK', '[]', 'null', '1', '"tags"'])(
      'when it holds “%s”, then it is not',
      (text) => {
        expect(parseTagMap(text)).toBeNull();
      },
    );
  });
});

describe('getTagMapFileName', () => {
  it.each([
    ['probation.template.docx', 'probation.map.json'],
    ['thu-viec.DOCX', 'thu-viec.map.json'],
  ])('when the Word file is %s, then the tag map is %s', (wordFile, tagMap) => {
    expect(getTagMapFileName(wordFile)).toBe(tagMap);
  });
});
