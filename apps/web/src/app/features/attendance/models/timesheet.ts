import { CALENDAR_DAY_TYPES } from '@app/core/api/enums';
import type { components } from '@app/core/api/schema';
import { getCompanyToday } from '@app/core/i18n/date-format';

type Schemas = components['schemas'];

export type Timesheet = Schemas['TimesheetDto'];
export type TimesheetDay = Schemas['TimesheetDayDto'];
export type TimesheetMonth = Schemas['TimesheetMonthDto'];
export type EmployeeTimesheet = Schemas['EmployeeTimesheetDto'];

const YEARS_BACK = 5;

export function getMonthRange(): { readonly first: string; readonly last: string } {
  const last = getCompanyToday().slice(0, 7);
  return { first: `${String(Number(last.slice(0, 4)) - YEARS_BACK)}-01`, last };
}

/** The month of the address, or the current one when it is missing or not a month. */
export function readMonth(value: string | undefined): string {
  return value !== undefined && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ? value
    : getMonthRange().last;
}

/** Every total of one employee: the days first, then leave and overtime. */
export const TOTAL_GROUPS = [
  ['workedDays', 'workingDays', 'publicHolidays', 'absentDays', 'incompleteDays', 'lateArrivals'],
  [
    'paidLeaveDays',
    'unpaidLeaveDays',
    'weekdayOvertimeHours',
    'restDayOvertimeHours',
    'publicHolidayOvertimeHours',
  ],
] as const satisfies readonly (readonly (keyof Timesheet)[])[];

/** A weekend says something only when the employee worked on it. */
export function isWorthShowing(day: TimesheetDay): boolean {
  return (
    day.dayType !== CALENDAR_DAY_TYPES.REST_DAY || day.checkInAt !== null || day.overtimeMinutes > 0
  );
}

/** What HR compares between employees; the page of one employee shows every total. */
export const LIST_TOTALS = [
  'workedDays',
  'absentDays',
  'incompleteDays',
  'lateArrivals',
  'paidLeaveDays',
  'unpaidLeaveDays',
  'overtimeHours',
] as const;

export type TimesheetRow = Timesheet & { readonly overtimeHours: string };

export function toTimesheetRow(timesheet: Timesheet): TimesheetRow {
  const hours =
    Number(timesheet.weekdayOvertimeHours) +
    Number(timesheet.restDayOvertimeHours) +
    Number(timesheet.publicHolidayOvertimeHours);
  return { ...timesheet, overtimeHours: hours === 0 ? '0' : hours.toFixed(2) };
}
