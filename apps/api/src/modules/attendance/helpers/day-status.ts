import { getMinuteOfDay } from '@api/common/datetime/time';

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

export interface DayFacts {
  readonly isWorkingDay: boolean;
  readonly isToday: boolean;
  readonly record: {
    readonly checkInAt: Date;
    readonly checkOutAt: Date | null;
    readonly shiftStartMinute: number;
  } | null;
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
  const late = facts.isWorkingDay && getMinuteOfDay(record.checkInAt) > record.shiftStartMinute;
  if (record.checkOutAt !== null) {
    return { status: AttendanceStatus.PRESENT, late };
  }
  return { status: facts.isToday ? AttendanceStatus.WORKING : AttendanceStatus.INCOMPLETE, late };
}
