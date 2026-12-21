import { getMinuteOfDay, toTimeOfDay } from '@api/common/datetime/time';
import type { AttendanceRecord } from '@api/generated/prisma/client';
import {
  type CalendarDay,
  CalendarDayType,
} from '@api/modules/administration/working-calendar.queries';
import type { AttendanceDayDto } from '@api/modules/attendance/dto/attendance.dto';
import type { ShiftTimes, StaffHistory } from '@api/modules/employees/shift-assignment.queries';

export const AttendanceStatus = {
  PRESENT: 'PRESENT',
  WORKING: 'WORKING',
  /** A past day with a check-in and no check-out: not counted as worked. */
  INCOMPLETE: 'INCOMPLETE',
  NOT_CHECKED_IN: 'NOT_CHECKED_IN',
  ABSENT: 'ABSENT',
  OFF: 'OFF',
} as const;
export type AttendanceStatus = (typeof AttendanceStatus)[keyof typeof AttendanceStatus];

export type LeavePart = 'FULL_DAY' | 'MORNING' | 'AFTERNOON';

export interface DayFacts {
  readonly isWorkingDay: boolean;
  readonly isToday: boolean;
  /** Approved leave in the morning, or for the whole day. */
  readonly hasMorningLeave?: boolean;
  readonly record: {
    readonly checkInAt: Date;
    readonly checkOutAt: Date | null;
    readonly shiftStartMinute: number;
  } | null;
}

export function hasMorningLeave(parts: readonly LeavePart[]): boolean {
  return parts.some((part) => part !== 'AFTERNOON');
}

export function getDayStatus(facts: DayFacts): { status: AttendanceStatus; late: boolean } {
  const { record } = facts;
  if (record === null) {
    if (!facts.isWorkingDay) {
      return { status: AttendanceStatus.OFF, late: false };
    }
    return {
      status: facts.isToday ? AttendanceStatus.NOT_CHECKED_IN : AttendanceStatus.ABSENT,
      late: false,
    };
  }
  // No grace period, compared to the minute; a rest day or day off is never late.
  const late =
    facts.isWorkingDay &&
    facts.hasMorningLeave !== true &&
    getMinuteOfDay(record.checkInAt) > record.shiftStartMinute;
  if (record.checkOutAt !== null) {
    return { status: AttendanceStatus.PRESENT, late };
  }
  return { status: facts.isToday ? AttendanceStatus.WORKING : AttendanceStatus.INCOMPLETE, late };
}

export interface AttendanceDayFacts {
  readonly day: CalendarDay;
  readonly shift: ShiftTimes | null;
  readonly record: AttendanceRecord | undefined;
  readonly leaveParts: readonly LeavePart[];
}

export function toAttendanceDayDto(facts: AttendanceDayFacts, today: string): AttendanceDayDto {
  const { day, shift, record } = facts;
  const { status, late } = getDayStatus({
    isWorkingDay: day.type === CalendarDayType.WORKING_DAY,
    isToday: day.date === today,
    hasMorningLeave: hasMorningLeave(facts.leaveParts),
    record: record ?? null,
  });
  // A day with a check-in keeps the shift times it had then.
  const startMinute = record?.shiftStartMinute ?? shift?.startMinute;
  const endMinute = record?.shiftEndMinute ?? shift?.endMinute;
  return {
    date: day.date,
    dayType: day.type,
    dayName: day.name,
    shiftName: shift?.name ?? null,
    shiftStartTime: startMinute === undefined ? null : toTimeOfDay(startMinute),
    shiftEndTime: endMinute === undefined ? null : toTimeOfDay(endMinute),
    checkInAt: record?.checkInAt.toISOString() ?? null,
    checkOutAt: record?.checkOutAt?.toISOString() ?? null,
    status,
    late,
  };
}

/** The assignments are oldest first. */
export function findShiftOn(
  assignments: StaffHistory['assignments'],
  date: string,
): ShiftTimes | null {
  const started = assignments.filter((assignment) => assignment.effectiveFrom <= date);
  return started.at(-1)?.shift ?? null;
}
