import { type Approver, canApprove, canEdit, isSelfApproval } from '@api/common/auth/approver';
import { getToday } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { AttendanceErrorCode } from '@api/modules/attendance/attendance.errors';

export function refuseUndecidable(approver: Approver, employeeId: string): void {
  if (!canApprove(approver, employeeId)) {
    throw new BusinessException(
      isSelfApproval(approver, employeeId)
        ? AttendanceErrorCode.REQUEST_OWN
        : AttendanceErrorCode.NOT_EDITABLE,
      'A Manager decides on this request',
    );
  }
}

export function refuseNotEditable(approver: Approver, employeeId: string): void {
  if (!canEdit(approver, employeeId)) {
    throw new BusinessException(
      isSelfApproval(approver, employeeId)
        ? AttendanceErrorCode.REQUEST_OWN
        : AttendanceErrorCode.NOT_EDITABLE,
      'The attendance of this person is not corrected directly by you',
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
