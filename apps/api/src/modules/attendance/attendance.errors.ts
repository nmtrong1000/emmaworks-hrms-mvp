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
} as const;
export type AttendanceErrorCode = (typeof AttendanceErrorCode)[keyof typeof AttendanceErrorCode];
