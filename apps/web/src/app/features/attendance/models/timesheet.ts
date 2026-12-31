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

/** The totals of one employee next to the days worked, by what they say. */
export const TOTAL_GROUPS = [
  {
    key: 'leave',
    icon: 'event_busy',
    unit: 'days',
    totals: ['paidLeaveDays', 'unpaidLeaveDays', 'publicHolidays'],
  },
  {
    key: 'overtime',
    icon: 'more_time',
    unit: 'hours',
    totals: ['weekdayOvertimeHours', 'restDayOvertimeHours', 'publicHolidayOvertimeHours'],
  },
  {
    key: 'attention',
    icon: 'warning',
    unit: null,
    totals: ['absentDays', 'incompleteDays', 'lateArrivals'],
  },
] as const satisfies readonly {
  readonly key: string;
  readonly icon: string;
  readonly unit: 'days' | 'hours' | null;
  readonly totals: readonly (keyof Timesheet)[];
}[];

export function isZero(total: string | number): boolean {
  return Number(total) === 0;
}

/** The share of the counted working days that were worked, from 0 to 100. */
export function getWorkedPercent({
  workedDays,
  workingDays,
}: Pick<Timesheet, 'workedDays' | 'workingDays'>): number {
  return workingDays === 0 ? 0 : Math.min(100, (Number(workedDays) / workingDays) * 100);
}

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
