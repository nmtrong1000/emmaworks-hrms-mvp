import { getToday } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type Approver, canApprove } from '@api/modules/administration/administration.queries';
import { AttendanceErrorCode } from '@api/modules/attendance/attendance.errors';

export function refuseOwnRequest(approver: Approver, employeeId: string): void {
  if (!canApprove(approver, employeeId)) {
    throw new BusinessException(
      AttendanceErrorCode.REQUEST_OWN,
      'Another active HR user decides on your attendance',
    );
  }
}

export function refuseInvalidTimes(workDate: string, startAt: Date, endAt: Date | null): void {
  if (getToday(startAt) !== workDate || (endAt !== null && getToday(endAt) !== workDate)) {
    throw new BusinessException(
      AttendanceErrorCode.REQUEST_INVALID_DATE,
      'The times must be on the work date',
    );
  }
  const now = new Date();
  if ((endAt !== null && endAt < startAt) || startAt > now || (endAt ?? now) > now) {
    throw new BusinessException(
      AttendanceErrorCode.REQUEST_INVALID_TIME,
      'The check-out must follow the check-in, and neither may be in the future',
    );
  }
}
