import { describePeriod, formatDays, getAttachmentContentType } from './leave';

const HALVES = { MORNING: 'sáng', AFTERNOON: 'chiều' } as const;
const getHalfLabel = (half: keyof typeof HALVES) => HALVES[half];

describe('AC-7.05 a request shows the half only where a day is not whole', () => {
  describe('given a half-day label of sáng or chiều', () => {
    it.each([
      ['2027-09-10', 'AFTERNOON', '2027-09-13', 'AFTERNOON', '2027-09-10 (chiều) – 2027-09-13'],
      ['2027-09-10', 'MORNING', '2027-09-10', 'MORNING', '2027-09-10 (sáng)'],
      ['2027-09-10', 'MORNING', '2027-09-10', 'AFTERNOON', '2027-09-10'],
    ] as const)(
      'when the request runs from %s %s to %s %s, then it reads %s',
      (startDate, startHalf, endDate, endHalf, text) => {
        const result = describePeriod({ startDate, startHalf, endDate, endHalf }, getHalfLabel);

        expect(result).toBe(text);
      },
    );
  });
});

describe('formatDays', () => {
  describe('given the API sends 16.5 days as "16.5"', () => {
    it.each([
      ['vi', '16,5'],
      ['en', '16.5'],
    ] as const)('when 16.5 days are written in %s, then they read %s', (language, text) => {
      const result = formatDays('16.5', language);

      expect(result).toBe(text);
    });
  });
});

describe('getAttachmentContentType', () => {
  describe('given attachments allow PDF, JPEG and PNG only', () => {
    it.each([
      ['giay-kham.PDF', 'application/pdf'],
      ['anh.jpeg', 'image/jpeg'],
      ['bang.docx', null],
    ])('when the file is %s, then the content type is %s', (fileName, contentType) => {
      const result = getAttachmentContentType(fileName);

      expect(result).toBe(contentType);
    });
  });
});
