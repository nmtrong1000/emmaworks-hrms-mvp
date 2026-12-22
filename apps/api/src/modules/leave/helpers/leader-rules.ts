import { type Approver, canApprove, isSelfApproval } from '@api/common/auth/approver';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { LeaveErrorCode } from '@api/modules/leave/leave.errors';

export function refuseUndecidable(approver: Approver, employeeId: string): void {
  if (!canApprove(approver, employeeId)) {
    throw new BusinessException(
      isSelfApproval(approver, employeeId)
        ? LeaveErrorCode.OWN_REQUEST
        : LeaveErrorCode.NOT_EDITABLE,
      'Only a Manager decides on the leave of this person',
    );
  }
}
