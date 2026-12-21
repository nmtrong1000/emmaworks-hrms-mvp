import { getLastDayOfMonth, getToday, listDays } from '@api/common/datetime/date';
import { getMinuteOfDay, toTimeOfDay } from '@api/common/datetime/time';
import type { EmployeeMonth, TimesheetExportData } from '@api/modules/attendance/timesheet.queries';

export type SheetCell = string | number | null;

type Day = EmployeeMonth['days'][number];

const PERSON_HEADER = ['Mã nhân viên', 'Họ tên', 'Phòng ban'];

// The file is always in Vietnamese: it goes to an accountant in Vietnam.
const LEGEND = [
  'X: đi làm, kèm giờ vào và giờ ra',
  'M: đi làm, đi muộn',
  'V: vắng',
  'P: nghỉ có lương',
  'KL: nghỉ không lương',
  'L: ngày lễ',
  'TC: có chấm công vào ngày nghỉ hoặc ngày lễ',
  '/2: nửa ngày',
  'Ô trống: ngày nghỉ, chưa vào làm hoặc đã nghỉ việc',
];

function formatTime(moment: string | null): string {
  return moment === null ? '' : toTimeOfDay(getMinuteOfDay(new Date(moment)));
}

function formatTimes(day: Day): string {
  return day.checkInAt === null
    ? ''
    : ` (${formatTime(day.checkInAt)}-${formatTime(day.checkOutAt)})`;
}

function getLeaveCode(leave: Day['leaves'][number]): string {
  return leave.paid ? 'P' : 'KL';
}

function getWorkCode(day: Day): string {
  if (day.checkInAt === null) {
    return 'V';
  }
  return day.late ? 'M' : 'X';
}

export function formatDayCell(day: Day): string {
  const times = formatTimes(day);
  if (day.dayType !== 'WORKING_DAY') {
    if (day.checkInAt !== null) {
      return `TC${times}`;
    }
    return day.dayType === 'DAY_OFF' ? 'L' : '';
  }
  const fullDay = day.leaves.find(({ part }) => part === 'FULL_DAY');
  if (fullDay !== undefined) {
    return `${getLeaveCode(fullDay)}${times}`;
  }
  if (day.leaves.length === 0) {
    return `${getWorkCode(day)}${times}`;
  }
  const halves = day.leaves.map((leave) => `${getLeaveCode(leave)}/2`);
  if (halves.length < 2) {
    halves.push(`${getWorkCode(day)}/2`);
  }
  return `${halves.join(' + ')}${times}`;
}

function formatMoment(moment: Date): string {
  const seconds = String(moment.getUTCSeconds()).padStart(2, '0');
  return `${getToday(moment)} ${toTimeOfDay(getMinuteOfDay(moment))}:${seconds}`;
}

function buildHeading(title: string, data: TimesheetExportData, exportedAt: Date): SheetCell[][] {
  const note = `Xuất lúc ${formatMoment(exportedAt)}`;
  return [
    [`${title} ${data.month}`],
    [data.provisional ? `${note}. Số liệu tạm tính đến hết ngày ${data.countedTo}.` : note],
  ];
}

function getPersonCells({ timesheet }: EmployeeMonth): SheetCell[] {
  return [timesheet.employeeCode, timesheet.fullName, timesheet.departmentName];
}

export function buildSummaryRows(data: TimesheetExportData, exportedAt: Date): SheetCell[][] {
  const types = new Map(
    data.employees
      .flatMap(({ timesheet }) => timesheet.leaveDays)
      .map((leave) => [leave.leaveTypeId, leave]),
  );
  const header = [
    ...PERSON_HEADER,
    'Ngày công của tháng',
    'Ngày công của nhân viên',
    'Ngày lễ',
    'Ngày đi làm',
    'Số lần đi muộn',
    'Ngày vắng',
    'Ngày thiếu giờ ra',
    ...[...types.values()].map(
      ({ leaveTypeName, paid }) => `${leaveTypeName} (${paid ? 'có lương' : 'không lương'})`,
    ),
    'Tổng nghỉ có lương',
    'Tổng nghỉ không lương',
    'Giờ tăng ca ngày thường',
    'Giờ tăng ca ngày nghỉ',
    'Giờ tăng ca ngày lễ',
  ];
  const rows = data.employees.map((employee): SheetCell[] => {
    const { timesheet } = employee;
    const daysByType = new Map(
      timesheet.leaveDays.map(({ leaveTypeId, days }) => [leaveTypeId, Number(days)]),
    );
    return [
      ...getPersonCells(employee),
      timesheet.monthWorkingDays,
      timesheet.workingDays,
      timesheet.publicHolidays,
      Number(timesheet.workedDays),
      timesheet.lateArrivals,
      Number(timesheet.absentDays),
      Number(timesheet.incompleteDays),
      ...[...types.keys()].map((id) => daysByType.get(id) ?? 0),
      Number(timesheet.paidLeaveDays),
      Number(timesheet.unpaidLeaveDays),
      Number(timesheet.weekdayOvertimeHours),
      Number(timesheet.restDayOvertimeHours),
      Number(timesheet.publicHolidayOvertimeHours),
    ];
  });
  return [...buildHeading('Bảng công tháng', data, exportedAt), header, ...rows];
}

export function buildDaysRows(data: TimesheetExportData, exportedAt: Date): SheetCell[][] {
  const people = data.employees.map((employee) => ({
    person: getPersonCells(employee),
    cells: new Map(employee.days.map((day) => [day.date, formatDayCell(day)])),
  }));
  // A day that is empty for everyone, such as a normal weekend, has no column.
  const dates = listDays(`${data.month}-01`, getLastDayOfMonth(data.month)).filter((date) =>
    people.some(({ cells }) => (cells.get(date) ?? '') !== ''),
  );
  const rows = people.map(({ person, cells }): SheetCell[] => [
    ...person,
    ...dates.map((date) => cells.get(date) ?? ''),
  ]);
  return [
    ...buildHeading('Chi tiết công tháng', data, exportedAt),
    [...PERSON_HEADER, ...dates],
    ...rows,
    [null],
    ...LEGEND.map((line) => [line]),
  ];
}
