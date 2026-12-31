import { describePeriod, findReturn, getAttachmentContentType, getFirstRequestDay } from './leave';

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

describe('findReturn', () => {
  const MARCH = new Map([['2027-03', new Set(['2027-03-13', '2027-03-14'])]]);

  describe('given 13 and 14 March are a weekend', () => {
    it.each([
      ['the end of Friday the 12th', '2027-03-12', 'AFTERNOON', '2027-03-15', 'MORNING'],
      ['noon of Friday the 12th', '2027-03-12', 'MORNING', '2027-03-12', 'AFTERNOON'],
    ] as const)(
      'when leave lasts to %s, then work starts again on the next working half day',
      (_case, endDate, endHalf, date, half) => {
        const period = { startDate: '2027-03-10', startHalf: 'MORNING', endDate, endHalf } as const;

        expect(findReturn(period, MARCH)).toEqual({ date, half });
      },
    );
  });

  describe('given the calendar of April is not known', () => {
    it('when leave lasts to 31 March, then the return is not known', () => {
      const period = {
        startDate: '2027-03-31',
        startHalf: 'MORNING',
        endDate: '2027-03-31',
        endHalf: 'AFTERNOON',
      } as const;

      expect(findReturn(period, MARCH)).toBeNull();
    });
  });
});

describe('getFirstRequestDay', () => {
  it.each([
    ['2027-09-01', '2027-08-01'],
    ['2027-03-31', '2027-02-01'],
    ['2028-01-15', '2027-12-01'],
  ])('when today is %s, then a request starts on %s at the earliest', (today, expected) => {
    expect(getFirstRequestDay(today)).toBe(expected);
  });
});
