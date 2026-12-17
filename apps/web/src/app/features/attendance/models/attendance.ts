import type { components } from '@app/core/api/schema';
import type { StatusTone } from '@app/shared/components/status-chip';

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
