import { countHalfDays, getDayPart, isValidPeriod } from './leave-days';

// 2027-09-10 is a Friday and 2027-09-13 a Monday.
const WORKING_DATES = new Set(['2027-09-09', '2027-09-10', '2027-09-13', '2027-09-14']);

describe('countHalfDays', () => {
  it('AC-7.05: counts working days only, from the afternoon of the start date', () => {
    const period = {
      startDate: '2027-09-10',
      startHalf: 'AFTERNOON' as const,
      endDate: '2027-09-13',
      endHalf: 'AFTERNOON' as const,
    };
    expect(countHalfDays(period, WORKING_DATES)).toBe(3);
  });

  it('counts a morning on a single day as a half day', () => {
    const period = {
      startDate: '2027-09-14',
      startHalf: 'MORNING' as const,
      endDate: '2027-09-14',
      endHalf: 'MORNING' as const,
    };
    expect(countHalfDays(period, WORKING_DATES)).toBe(1);
  });

  it('AC-7.08: a public holiday inside the request is not counted', () => {
    const period = {
      startDate: '2027-09-09',
      startHalf: 'MORNING' as const,
      endDate: '2027-09-14',
      endHalf: 'AFTERNOON' as const,
    };
    const withHoliday = new Set(WORKING_DATES);
    withHoliday.delete('2027-09-13');
    expect(countHalfDays(period, WORKING_DATES)).toBe(8);
    expect(countHalfDays(period, withHoliday)).toBe(6);
  });
});

describe('getDayPart', () => {
  const period = {
    startDate: '2027-09-10',
    startHalf: 'AFTERNOON' as const,
    endDate: '2027-09-13',
    endHalf: 'MORNING' as const,
  };

  it('AC-7.10: tells the half of the first and last day', () => {
    expect(getDayPart(period, '2027-09-10')).toBe('AFTERNOON');
    expect(getDayPart(period, '2027-09-13')).toBe('MORNING');
    expect(getDayPart(period, '2027-09-11')).toBe('FULL_DAY');
    expect(getDayPart(period, '2027-09-14')).toBeNull();
  });
});

describe('isValidPeriod', () => {
  it('refuses an end before the start and an afternoon-to-morning day', () => {
    const day = { startDate: '2027-09-10', endDate: '2027-09-10' };
    expect(isValidPeriod({ ...day, startHalf: 'AFTERNOON', endHalf: 'MORNING' })).toBe(false);
    expect(isValidPeriod({ ...day, startHalf: 'MORNING', endHalf: 'MORNING' })).toBe(true);
    expect(
      isValidPeriod({
        startDate: '2027-09-10',
        startHalf: 'MORNING',
        endDate: '2027-09-09',
        endHalf: 'AFTERNOON',
      }),
    ).toBe(false);
  });
});
