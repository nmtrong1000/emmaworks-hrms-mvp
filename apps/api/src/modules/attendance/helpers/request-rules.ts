import { getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { Prisma } from '@api/generated/prisma/client';
import { type Approver, canApprove } from '@api/modules/administration/administration.service';
import { AttendanceErrorCode } from '@api/modules/attendance/attendance.errors';

/** Rules shared by correction requests, overtime requests and HR's own corrections (BRD 3, 4.2). */

/** HR decides on, or corrects, their own attendance only as the only active HR user (BRD 3). */
export function refuseOwnRequest(approver: Approver, employeeId: string): void {
  if (!canApprove(approver, employeeId)) {
    throw new BusinessException(
      AttendanceErrorCode.REQUEST_OWN,
      'Another active HR user decides on your attendance',
    );
  }
}

/** Both times are on the work date, in order and not in the future. */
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

/** The `from`–`to` filter of a request list, on the work date. */
export function getWorkDateFilter(query: {
  readonly from?: string;
  readonly to?: string;
}): Prisma.DateTimeFilter {
  return {
    gte: query.from === undefined ? undefined : parseDay(query.from),
    lte: query.to === undefined ? undefined : parseDay(query.to),
  };
}

/** The employee name or code filter of a request list. */
export function getEmployeeFilter(q: string | undefined): Prisma.EmployeeWhereInput | undefined {
  return q === undefined
    ? undefined
    : {
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { code: { contains: q, mode: 'insensitive' } },
        ],
      };
}
