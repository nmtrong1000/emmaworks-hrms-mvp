import { formatFileSize, getDocumentContentType } from './employee-document';

describe('getDocumentContentType', () => {
  describe('given documents allow PDF, Word, JPEG and PNG only', () => {
    it.each([
      ['hop-dong.pdf', 'application/pdf'],
      ['CV.DOCX', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      ['anh.jpeg', 'image/jpeg'],
      ['anh.JPG', 'image/jpeg'],
      ['scan.png', 'image/png'],
      ['don.doc', 'application/msword'],
    ])('when the file is %s, then the content type is %s', (fileName, contentType) => {
      const result = getDocumentContentType(fileName);

      expect(result).toBe(contentType);
    });

    it.each(['tai-lieu.zip', 'pdf', 'script.pdf.exe', 'README'])(
      'when the file is %s, then it is refused',
      (fileName) => {
        const result = getDocumentContentType(fileName);

        expect(result).toBeNull();
      },
    );
  });
});

describe('formatFileSize', () => {
  describe('given sizes in KB below 1 MB, at least 1 KB, and in MB from 1 MB', () => {
    it.each([
      [10 * 1024 * 1024, '10.0 MB'],
      [2_500_000, '2.4 MB'],
      [250_000, '244 KB'],
      [10, '1 KB'],
    ])('when the size is %i bytes, then it shows as %s', (bytes, size) => {
      const result = formatFileSize(bytes);

      expect(result).toBe(size);
    });
  });
});
