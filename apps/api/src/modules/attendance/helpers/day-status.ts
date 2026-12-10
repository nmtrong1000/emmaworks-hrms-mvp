import { getMinuteOfDay } from '@api/common/http/time-of-day';

/** The status of an employee's day (BRD 5.2), worked out when read and never stored. */
export const AttendanceStatus = {
  /** Checked in and out. */
  PRESENT: 'PRESENT',
  /** Today: checked in, not out yet. */
  WORKING: 'WORKING',
  /** A past day with a check-in and no check-out: not counted as worked. */
  INCOMPLETE: 'INCOMPLETE',
  /** Today: a working day with no check-in yet. */
  NOT_CHECKED_IN: 'NOT_CHECKED_IN',
  /** A past working day with no check-in. */
  ABSENT: 'ABSENT',
  /** A rest day or day off with no check-in. */
  OFF: 'OFF',
} as const;
export type AttendanceStatus = (typeof AttendanceStatus)[keyof typeof AttendanceStatus];

export interface DayFacts {
  readonly isWorkingDay: boolean;
  /** True for today; earlier days are over. */
  readonly isToday: boolean;
  readonly record: {
    readonly checkInAt: Date;
    readonly checkOutAt: Date | null;
    readonly shiftStartMinute: number;
  } | null;
}

/** Status and late arrival of one day (BRD 5.2; Open questions 6, 8, 9). */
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
