import { formatFileSize, getDocumentContentType } from './employee-document';

describe('getDocumentContentType', () => {
  it.each([
    ['hop-dong.pdf', 'application/pdf'],
    ['CV.DOCX', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['anh.jpeg', 'image/jpeg'],
    ['anh.JPG', 'image/jpeg'],
    ['scan.png', 'image/png'],
    ['don.doc', 'application/msword'],
  ])('gives the content type of %s', (fileName, contentType) => {
    expect(getDocumentContentType(fileName)).toBe(contentType);
  });

  it.each(['tai-lieu.zip', 'pdf', 'script.pdf.exe', 'README'])('refuses %s', (fileName) => {
    expect(getDocumentContentType(fileName)).toBeNull();
  });
});

describe('formatFileSize', () => {
  it('shows megabytes with one decimal and smaller files in kilobytes', () => {
    expect(formatFileSize(10 * 1024 * 1024)).toBe('10.0 MB');
    expect(formatFileSize(2_500_000)).toBe('2.4 MB');
    expect(formatFileSize(250_000)).toBe('244 KB');
    expect(formatFileSize(10)).toBe('1 KB');
  });
});
