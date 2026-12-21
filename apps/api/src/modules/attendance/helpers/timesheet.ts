import { isWeekend } from '@api/common/datetime/date';
import { CalendarDayType } from '@api/modules/administration/working-calendar.queries';
import {
  AttendanceStatus,
  type DayFacts,
  type LeavePart,
  getDayStatus,
  hasMorningLeave,
} from './day-status';

export interface TimesheetDay {
  readonly date: string;
  readonly type: CalendarDayType;
  readonly record: DayFacts['record'];
  readonly leaveParts: readonly LeavePart[];
}

/** Days are counted in half days, so sums never round. */
export interface DayCounts {
  readonly workingDays: number;
  readonly publicHolidays: number;
  readonly workedHalfDays: number;
  readonly absentHalfDays: number;
  readonly incompleteHalfDays: number;
  readonly lateArrivals: number;
  readonly checkedInOnLeaveDates: readonly string[];
}

export function countLeaveHalfDays(parts: readonly LeavePart[]): number {
  return parts.reduce((sum, part) => sum + (part === 'FULL_DAY' ? 2 : 1), 0);
}

/** The days must be over: a day without a check-in is an absence. */
export function countDays(days: readonly TimesheetDay[]): DayCounts {
  const checkedInOnLeaveDates: string[] = [];
  const counts = {
    workingDays: 0,
    publicHolidays: 0,
    workedHalfDays: 0,
    absentHalfDays: 0,
    incompleteHalfDays: 0,
    lateArrivals: 0,
    checkedInOnLeaveDates,
  };
  for (const day of days) {
    if (day.type === CalendarDayType.DAY_OFF && !isWeekend(day.date)) {
      counts.publicHolidays += 1;
    }
    if (day.type !== CalendarDayType.WORKING_DAY) {
      continue;
    }
    counts.workingDays += 1;
    const halfDays = 2 - countLeaveHalfDays(day.leaveParts);
    if (halfDays === 0) {
      if (day.record !== null) {
        checkedInOnLeaveDates.push(day.date);
      }
      continue;
    }
    const { status, late } = getDayStatus({
      isWorkingDay: true,
      isToday: false,
      hasMorningLeave: hasMorningLeave(day.leaveParts),
      record: day.record,
    });
    if (status === AttendanceStatus.PRESENT) {
      counts.workedHalfDays += halfDays;
    } else if (status === AttendanceStatus.INCOMPLETE) {
      counts.incompleteHalfDays += halfDays;
    } else {
      counts.absentHalfDays += halfDays;
    }
    if (late) {
      counts.lateArrivals += 1;
    }
  }
  return counts;
}

export interface DayLeave {
  readonly leaveTypeId: string;
  readonly leaveTypeName: string;
  readonly paid: boolean;
  readonly part: LeavePart;
}

export interface LeaveTypeTotal {
  readonly leaveTypeId: string;
  readonly leaveTypeName: string;
  readonly paid: boolean;
  readonly halfDays: number;
}

export function sumLeaves(
  days: readonly { readonly type: CalendarDayType; readonly leaves: readonly DayLeave[] }[],
): LeaveTypeTotal[] {
  const totals = new Map<string, LeaveTypeTotal>();
  for (const day of days) {
    if (day.type !== CalendarDayType.WORKING_DAY) {
      continue;
    }
    for (const { part, ...type } of day.leaves) {
      const halfDays = (totals.get(type.leaveTypeId)?.halfDays ?? 0) + countLeaveHalfDays([part]);
      totals.set(type.leaveTypeId, { ...type, halfDays });
    }
  }
  return [...totals.values()];
}
