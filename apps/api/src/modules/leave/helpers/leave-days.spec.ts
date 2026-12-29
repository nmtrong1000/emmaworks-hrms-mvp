import { countHalfDays, getFirstRequestDay, isValidPeriod } from './leave-days';

// 2027-09-10 is a Friday and 2027-09-13 a Monday.
const WORKING_DATES = new Set(['2027-09-09', '2027-09-10', '2027-09-13', '2027-09-14']);

describe('AC-7.05 a request counts working days by the half', () => {
  describe('given working days from 9 to 14 September 2027', () => {
    it('when the request runs from Friday afternoon to Monday afternoon, then it counts 3 halves, skipping the weekend', () => {
      const period = {
        startDate: '2027-09-10',
        startHalf: 'AFTERNOON' as const,
        endDate: '2027-09-13',
        endHalf: 'AFTERNOON' as const,
      };

      const halves = countHalfDays(period, WORKING_DATES);

      expect(halves).toBe(3);
    });

    it('when the request is a morning on a single day, then it counts 1 half', () => {
      const period = {
        startDate: '2027-09-14',
        startHalf: 'MORNING' as const,
        endDate: '2027-09-14',
        endHalf: 'MORNING' as const,
      };

      const halves = countHalfDays(period, WORKING_DATES);

      expect(halves).toBe(1);
    });
  });
});

describe('AC-7.08 a public holiday inside a request is not counted', () => {
  const period = {
    startDate: '2027-09-09',
    startHalf: 'MORNING' as const,
    endDate: '2027-09-14',
    endHalf: 'AFTERNOON' as const,
  };

  describe('given no public holiday from Thursday to Tuesday', () => {
    it('when the request runs from Thursday to Tuesday, then it counts 8 halves', () => {
      const halves = countHalfDays(period, WORKING_DATES);

      expect(halves).toBe(8);
    });
  });

  describe('given Monday is a public holiday', () => {
    let workingDates: Set<string>;

    beforeEach(() => {
      workingDates = new Set(WORKING_DATES);
      workingDates.delete('2027-09-13');
    });

    it('when the request runs from Thursday to Tuesday, then it counts 6 halves', () => {
      const halves = countHalfDays(period, workingDates);

      expect(halves).toBe(6);
    });
  });
});

describe('isValidPeriod', () => {
  describe('given a period that starts and ends on a morning or an afternoon', () => {
    it.each([
      ['a morning on one day', '2027-09-10', 'MORNING', '2027-09-10', 'MORNING', true],
      [
        'afternoon to morning on one day',
        '2027-09-10',
        'AFTERNOON',
        '2027-09-10',
        'MORNING',
        false,
      ],
      ['an end before the start', '2027-09-10', 'MORNING', '2027-09-09', 'AFTERNOON', false],
    ] as const)(
      'when the period is %s, then it is valid: %s',
      (_case, startDate, startHalf, endDate, endHalf, valid) => {
        const result = isValidPeriod({ startDate, startHalf, endDate, endHalf });

        expect(result).toBe(valid);
      },
    );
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
