import { describePeriod, formatDays, getAttachmentContentType } from './leave';

const HALVES = { MORNING: 'sáng', AFTERNOON: 'chiều' } as const;
const halfLabel = (half: keyof typeof HALVES) => HALVES[half];

describe('describePeriod', () => {
  it('AC-7.05 shows the half only where a day is not whole', () => {
    expect(
      describePeriod(
        {
          startDate: '2027-09-10',
          startHalf: 'AFTERNOON',
          endDate: '2027-09-13',
          endHalf: 'AFTERNOON',
        },
        halfLabel,
      ),
    ).toBe('2027-09-10 (chiều) – 2027-09-13');
    expect(
      describePeriod(
        {
          startDate: '2027-09-10',
          startHalf: 'MORNING',
          endDate: '2027-09-10',
          endHalf: 'MORNING',
        },
        halfLabel,
      ),
    ).toBe('2027-09-10 (sáng)');
    expect(
      describePeriod(
        {
          startDate: '2027-09-10',
          startHalf: 'MORNING',
          endDate: '2027-09-10',
          endHalf: 'AFTERNOON',
        },
        halfLabel,
      ),
    ).toBe('2027-09-10');
  });
});

describe('formatDays', () => {
  it('writes a half day with a comma in Vietnamese', () => {
    expect(formatDays('16.5', 'vi')).toBe('16,5');
    expect(formatDays('16.5', 'en')).toBe('16.5');
  });
});

describe('getAttachmentContentType', () => {
  it('accepts PDF, JPG and PNG only', () => {
    expect(getAttachmentContentType('giay-kham.PDF')).toBe('application/pdf');
    expect(getAttachmentContentType('anh.jpeg')).toBe('image/jpeg');
    expect(getAttachmentContentType('bang.docx')).toBeNull();
  });
});
