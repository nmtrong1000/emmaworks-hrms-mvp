import type { components } from '@app/core/api/schema';
import { formatTime } from '@app/core/i18n/date-format';
import type { StatusTone } from '@app/shared/components/status-chip';
import type { FilterOption } from '@app/shared/table-config';

type Schemas = components['schemas'];

export type AttendanceDay = Schemas['AttendanceDayDto'];
export type AttendanceMonth = Schemas['AttendanceMonthDto'];
export type DailyAttendanceItem = Schemas['DailyAttendanceItemDto'];
export type AttendanceStatus = Schemas['AttendanceStatus'];

export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = [
  'PRESENT',
  'WORKING',
  'INCOMPLETE',
  'NOT_CHECKED_IN',
  'ABSENT',
  'OFF',
];

export const ATTENDANCE_STATUS_TONE: Readonly<Record<AttendanceStatus, StatusTone>> = {
  PRESENT: 'approved',
  WORKING: 'approved',
  INCOMPLETE: 'pending',
  NOT_CHECKED_IN: 'cancelled',
  ABSENT: 'rejected',
  OFF: 'cancelled',
};

export const ATTENDANCE_STATUS_OPTIONS: readonly FilterOption[] = ATTENDANCE_STATUSES.map(
  (value) => ({ value, label: `attendance.status.${value}` }),
);

export function formatShift({
  shiftStartTime,
  shiftEndTime,
}: Pick<AttendanceDay, 'shiftStartTime' | 'shiftEndTime'>): string | null {
  return shiftStartTime === null ? null : `${shiftStartTime}–${shiftEndTime ?? ''}`;
}

/** The query of a month of days that is already in the browser. */
export interface DayQuery {
  readonly sort?: 'date' | '-date' | 'checkInAt' | '-checkInAt' | 'checkOutAt' | '-checkOutAt';
  readonly status?: AttendanceStatus[];
}

export const DAY_SORT_READERS = {
  date: (day: AttendanceDay) => day.date,
  checkInAt: (day: AttendanceDay) => formatTime(day.checkInAt),
  checkOutAt: (day: AttendanceDay) => formatTime(day.checkOutAt),
};
