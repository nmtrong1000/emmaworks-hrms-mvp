/** Business error codes of the Attendance module (docs/conventions/API_DESIGN.md). */
export const AttendanceErrorCode = {
  /** The employee has no shift on the day, so a check-in cannot be judged (Open question 3). */
  NO_SHIFT: 'ATTENDANCE_NO_SHIFT',
  /** The day is before the start date or after the last working day. */
  NOT_EMPLOYED: 'ATTENDANCE_NOT_EMPLOYED',
  /** The employee has already checked in today; the first check-in counts. */
  ALREADY_CHECKED_IN: 'ATTENDANCE_ALREADY_CHECKED_IN',
  /** A check-out needs a check-in on the same day. */
  NOT_CHECKED_IN: 'ATTENDANCE_NOT_CHECKED_IN',
  /** The daily list shows today and earlier days only. */
  DATE_IN_FUTURE: 'ATTENDANCE_DATE_IN_FUTURE',
  CORRECTION_PENDING_EXISTS: 'ATTENDANCE_CORRECTION_PENDING_EXISTS',
  REQUEST_NOT_PENDING: 'ATTENDANCE_REQUEST_NOT_PENDING',
  REQUEST_OWN: 'ATTENDANCE_REQUEST_OWN',
  REQUEST_INVALID_DATE: 'ATTENDANCE_REQUEST_INVALID_DATE',
  REQUEST_INVALID_TIME: 'ATTENDANCE_REQUEST_INVALID_TIME',
  REQUEST_OVERLAP: 'ATTENDANCE_REQUEST_OVERLAP',
  REQUEST_NO_SHIFT: 'ATTENDANCE_REQUEST_NO_SHIFT',
} as const;
export type AttendanceErrorCode = (typeof AttendanceErrorCode)[keyof typeof AttendanceErrorCode];
