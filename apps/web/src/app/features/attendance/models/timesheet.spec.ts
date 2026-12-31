import {
  type Timesheet,
  type TimesheetDay,
  getMonthRange,
  getWorkedPercent,
  isWorthShowing,
  readMonth,
  toTimesheetRow,
} from './timesheet';

describe('the month of the timesheet pages', () => {
  // 2027-03-01 in Vietnam, still 2027-02-28 in UTC.
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2027-02-28T18:00:00Z') });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  describe('given it is already March 2027 in Vietnam', () => {
    it('when the range is read, then it ends at March and starts five years back', () => {
      expect(getMonthRange()).toEqual({ first: '2022-01', last: '2027-03' });
    });

    it.each([
      ['2026-12', '2026-12'],
      ['2026-13', '2027-03'],
      ['abc', '2027-03'],
      [undefined, '2027-03'],
    ])('when the address has the month %s, then %s opens', (value, expected) => {
      expect(readMonth(value)).toBe(expected);
    });
  });
});

describe('the overtime of a row in the list', () => {
  it.each([
    ['6.83', '4.00', '0.10', '10.93'],
    ['0.00', '0.00', '0.00', '0'],
  ])(
    'given %s, %s and %s hours, when the row is made, then it shows %s',
    (weekdayOvertimeHours, restDayOvertimeHours, publicHolidayOvertimeHours, expected) => {
      const timesheet = {
        weekdayOvertimeHours,
        restDayOvertimeHours,
        publicHolidayOvertimeHours,
      } as Timesheet;

      expect(toTimesheetRow(timesheet).overtimeHours).toBe(expected);
    },
  );
});

describe('the share of days worked', () => {
  it.each([
    ['18', 23, 78.26],
    ['24', 23, 100],
    ['0', 0, 0],
  ])(
    'given %s days worked of %s, when the bar is drawn, then it is %s percent',
    (workedDays, workingDays, percent) => {
      expect(getWorkedPercent({ workedDays, workingDays })).toBeCloseTo(percent, 2);
    },
  );
});

describe('the days of an employee', () => {
  it.each([
    ['a normal Saturday', { dayType: 'REST_DAY' }, false],
    ['a Saturday with a check-in', { dayType: 'REST_DAY', checkInAt: '2027-03-13T01:00Z' }, true],
    ['a Saturday with overtime', { dayType: 'REST_DAY', overtimeMinutes: 60 }, true],
    ['a public holiday', { dayType: 'DAY_OFF' }, true],
    ['a working day', { dayType: 'WORKING_DAY' }, true],
  ] as const)(
    'given %s, when the days are listed, then it shows only if worth it',
    (_name, fields, shown) => {
      const day = { checkInAt: null, overtimeMinutes: 0, ...fields } as TimesheetDay;

      expect(isWorthShowing(day)).toBe(shown);
    },
  );
});
