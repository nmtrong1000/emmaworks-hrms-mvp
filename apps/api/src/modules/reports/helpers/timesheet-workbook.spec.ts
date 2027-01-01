import type { EmployeeMonth, TimesheetExportData } from '@api/modules/attendance/timesheet.queries';
import { buildDaysRows, buildSummaryRows, formatDayCell } from './timesheet-workbook';

type Day = EmployeeMonth['days'][number];
type Leave = Day['leaves'][number];

const EXPORTED_AT = new Date('2027-04-01T09:30:00+07:00');

function buildDay(date: string, fields: Partial<Day> = {}): Day {
  return {
    date,
    dayType: 'WORKING_DAY',
    dayName: null,
    shiftName: 'Ca hành chính',
    shiftStartTime: '08:00',
    shiftEndTime: '17:00',
    checkInAt: null,
    checkOutAt: null,
    status: 'ABSENT',
    late: false,
    leaves: [],
    overtimeMinutes: 0,
    ...fields,
  };
}

function buildWorkedFields(checkIn: string, checkOut: string | null, late = false): Partial<Day> {
  return {
    status: checkOut === null ? 'INCOMPLETE' : 'PRESENT',
    late,
    checkInAt: new Date(`2027-03-10T${checkIn}:00+07:00`).toISOString(),
    checkOutAt:
      checkOut === null ? null : new Date(`2027-03-10T${checkOut}:00+07:00`).toISOString(),
  };
}

function buildLeave(part: Leave['part'], paid = true): Leave {
  return { leaveTypeName: paid ? 'Phép năm' : 'Nghỉ không lương', paid, part };
}

function buildEmployee(fullName: string, fields: Partial<EmployeeMonth['timesheet']> = {}) {
  return {
    month: '2027-03',
    from: '2027-03-01',
    to: '2027-03-31',
    countedTo: '2027-03-31',
    provisional: false,
    monthWorkingDays: 23,
    employeeId: fullName,
    employeeCode: `NV-${fullName}`,
    fullName,
    departmentName: 'Kỹ thuật',
    workingDays: 23,
    publicHolidays: 0,
    workedDays: '19.5',
    absentDays: '1',
    incompleteDays: '0',
    lateArrivals: 2,
    paidLeaveDays: '1.5',
    unpaidLeaveDays: '1',
    leaveDays: [],
    weekdayOvertimeHours: '6.83',
    restDayOvertimeHours: '4.00',
    publicHolidayOvertimeHours: '0.00',
    checkedInOnLeaveDates: [],
    ...fields,
  };
}

describe('AC-10.06 a cell of the daily sheet has the status and the times', () => {
  describe('given one day of an employee', () => {
    it.each([
      ['worked on time', buildWorkedFields('07:55', '17:20'), 'X (07:55-17:20)'],
      ['worked and late', buildWorkedFields('08:12', '17:00', true), 'M (08:12-17:00)'],
      ['absent', {}, 'V'],
      ['on paid leave', { leaves: [buildLeave('FULL_DAY')] }, 'P'],
      ['on unpaid leave', { leaves: [buildLeave('FULL_DAY', false)] }, 'KL'],
      [
        'on full-day leave with a check-in',
        { ...buildWorkedFields('08:00', '17:00'), leaves: [buildLeave('FULL_DAY')] },
        'P (08:00-17:00)',
      ],
      [
        'on full-day leave with a check-in only',
        { ...buildWorkedFields('08:00', null), leaves: [buildLeave('FULL_DAY')] },
        'P (08:00-)',
      ],
      [
        'on morning leave, then worked',
        { ...buildWorkedFields('13:30', '17:30'), leaves: [buildLeave('MORNING')] },
        'P/2 + X/2 (13:30-17:30)',
      ],
      [
        'late, then on afternoon leave',
        { ...buildWorkedFields('08:12', '12:00', true), leaves: [buildLeave('AFTERNOON', false)] },
        'KL/2 + M/2 (08:12-12:00)',
      ],
      ['on morning leave, then absent', { leaves: [buildLeave('MORNING')] }, 'P/2 + V/2'],
      [
        'on two half days of different leave',
        { leaves: [buildLeave('MORNING'), buildLeave('AFTERNOON', false)] },
        'P/2 + KL/2',
      ],
      ['a rest day', { dayType: 'REST_DAY', status: 'OFF' }, ''],
      [
        'a rest day inside a leave',
        { dayType: 'REST_DAY', status: 'OFF', leaves: [buildLeave('FULL_DAY')] },
        '',
      ],
      ['a public holiday', { dayType: 'DAY_OFF', status: 'OFF' }, 'L'],
      [
        'a rest day with a check-in',
        { ...buildWorkedFields('08:00', '12:00'), dayType: 'REST_DAY' },
        'TC (08:00-12:00)',
      ],
      [
        'a public holiday with a check-in',
        { ...buildWorkedFields('08:00', '12:00'), dayType: 'DAY_OFF' },
        'TC (08:00-12:00)',
      ],
    ] satisfies [string, Partial<Day>, string][])(
      'when the day is %s, then the cell is as designed',
      (_case, fields, expected) => {
        expect(formatDayCell(buildDay('2027-03-10', fields))).toBe(expected);
      },
    );
  });
});

describe('AC-10.06 the summary sheet has one row per employee', () => {
  const annual = { leaveTypeId: 'annual', leaveTypeName: 'Phép năm', paid: true };
  const sick = { leaveTypeId: 'sick', leaveTypeName: 'Nghỉ ốm', paid: false };

  describe('given An with annual leave and Bình with sick leave in March 2027', () => {
    const data: TimesheetExportData = {
      month: '2027-03',
      from: '2027-03-01',
      to: '2027-03-31',
      countedTo: '2027-03-31',
      provisional: false,
      employees: [
        { timesheet: buildEmployee('An', { leaveDays: [{ ...annual, days: '1.5' }] }), days: [] },
        { timesheet: buildEmployee('Bình', { leaveDays: [{ ...sick, days: '1' }] }), days: [] },
      ],
    };

    it('when it is built, then each leave type has a column and numbers are numbers', () => {
      const [title, note, header, ...rows] = buildSummaryRows(data, EXPORTED_AT);

      expect(title).toEqual(['Bảng công tháng 2027-03 (2027-03-01 đến 2027-03-31)']);
      expect(note).toEqual(['Xuất lúc 2027-04-01 09:30:00']);
      expect(header).toEqual([
        'Mã nhân viên',
        'Họ tên',
        'Phòng ban',
        'Ngày công của tháng',
        'Ngày công của nhân viên',
        'Ngày lễ',
        'Ngày đi làm',
        'Số lần đi muộn',
        'Ngày vắng',
        'Ngày thiếu giờ ra',
        'Phép năm (có lương)',
        'Nghỉ ốm (không lương)',
        'Tổng nghỉ có lương',
        'Tổng nghỉ không lương',
        'Giờ tăng ca ngày thường',
        'Giờ tăng ca ngày nghỉ',
        'Giờ tăng ca ngày lễ',
      ]);
      expect(rows).toEqual([
        ['NV-An', 'An', 'Kỹ thuật', 23, 23, 0, 19.5, 2, 1, 0, 1.5, 0, 1.5, 1, 6.83, 4, 0],
        ['NV-Bình', 'Bình', 'Kỹ thuật', 23, 23, 0, 19.5, 2, 1, 0, 0, 1, 1.5, 1, 6.83, 4, 0],
      ]);
    });
  });

  describe('given the current month counted up to 2027-03-16', () => {
    const data: TimesheetExportData = {
      month: '2027-03',
      from: '2027-03-01',
      to: '2027-03-31',
      countedTo: '2027-03-16',
      provisional: true,
      employees: [],
    };

    it.each([
      ['summary', buildSummaryRows],
      ['daily', buildDaysRows],
    ])('when the %s sheet is built, then it says the numbers are provisional', (_sheet, build) => {
      expect(build(data, EXPORTED_AT)[1]).toEqual([
        'Xuất lúc 2027-04-01 09:30:00. Số liệu tạm tính đến hết ngày 2027-03-16.',
      ]);
    });
  });
});

describe('AC-10.06 the daily sheet has one row per employee and one column per day with something to show', () => {
  describe('given An was absent on 2027-03-09 and worked on 2027-03-10', () => {
    const data: TimesheetExportData = {
      month: '2027-03',
      from: '2027-03-01',
      to: '2027-03-31',
      countedTo: '2027-03-31',
      provisional: false,
      employees: [
        {
          timesheet: buildEmployee('An'),
          days: [
            buildDay('2027-03-09'),
            buildDay('2027-03-10', buildWorkedFields('07:55', '17:20')),
          ],
        },
      ],
    };

    it('when it is built, then only the two days have a column', () => {
      const [, , header, row] = buildDaysRows(data, EXPORTED_AT);

      expect(header).toEqual(['Mã nhân viên', 'Họ tên', 'Phòng ban', '2027-03-09', '2027-03-10']);
      expect(row).toEqual(['NV-An', 'An', 'Kỹ thuật', 'V', 'X (07:55-17:20)']);
    });

    it('when only Bình checked in on Saturday, then Saturday has a column and Sunday has none', () => {
      const buildWeekend = (fields: Partial<Day> = {}) => [
        buildDay('2027-03-13', { dayType: 'REST_DAY', status: 'OFF', ...fields }),
        buildDay('2027-03-14', { dayType: 'REST_DAY', status: 'OFF' }),
      ];
      const employees = [
        { timesheet: buildEmployee('An'), days: buildWeekend() },
        {
          timesheet: buildEmployee('Bình'),
          days: buildWeekend(buildWorkedFields('08:00', '12:00')),
        },
      ];
      const [, , header, an, binh] = buildDaysRows({ ...data, employees }, EXPORTED_AT);

      expect(header.slice(3)).toEqual(['2027-03-13']);
      expect(an.slice(3)).toEqual(['']);
      expect(binh.slice(3)).toEqual(['TC (08:00-12:00)']);
    });

    it('when it is built, then the codes are explained under the table', () => {
      const text = buildDaysRows(data, EXPORTED_AT)
        .slice(4)
        .flat()
        .filter((cell) => cell !== null)
        .join('\n');

      for (const code of ['X: ', 'M: ', 'V: ', 'P: ', 'KL: ', 'L: ', 'TC: ', 'Ô trống: ']) {
        expect(text).toContain(code);
      }
    });
  });
});

describe('AC-16.02 the export covers the pay period', () => {
  describe('given the period of March 2027 runs from 2027-02-26 to 2027-03-25', () => {
    const data: TimesheetExportData = {
      month: '2027-03',
      from: '2027-02-26',
      to: '2027-03-25',
      countedTo: '2027-03-25',
      provisional: false,
      employees: [
        {
          timesheet: buildEmployee('An'),
          days: [
            buildDay('2027-02-26', buildWorkedFields('07:55', '17:20')),
            buildDay('2027-03-25'),
          ],
        },
      ],
    };

    it('when it is built, then both sheets name the dates and the days of February have a column', () => {
      const [title, , header] = buildDaysRows(data, EXPORTED_AT);

      expect(title).toEqual(['Chi tiết công tháng 2027-03 (2027-02-26 đến 2027-03-25)']);
      expect(header.slice(3)).toEqual(['2027-02-26', '2027-03-25']);
      expect(buildSummaryRows(data, EXPORTED_AT)[0]).toEqual([
        'Bảng công tháng 2027-03 (2027-02-26 đến 2027-03-25)',
      ]);
    });
  });
});
