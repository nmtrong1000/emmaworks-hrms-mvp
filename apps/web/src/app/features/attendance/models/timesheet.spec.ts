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
  describe('given the current period is March 2027', () => {
    it('when the range is read, then it ends at March and starts five years back', () => {
      expect(getMonthRange('2027-03')).toEqual({ first: '2022-01', last: '2027-03' });
    });
  });

  describe('given a month in the address', () => {
    it.each([
      ['2026-12', '2026-12'],
      ['2026-13', null],
      ['abc', null],
      [undefined, null],
    ])('when it is %s, then %s is read', (value, expected) => {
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
