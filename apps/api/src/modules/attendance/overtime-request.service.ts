import { Injectable, NotFoundException } from '@nestjs/common';
import { type Approver, isSelfApproval } from '@api/common/auth/approver';
import { getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type OvertimeRequest, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, OvertimeRequestStatus } from '@api/generated/prisma/enums';
import { AttendanceErrorCode } from './attendance.errors';
import { refuseUndecidable } from './helpers/request-rules';
import type {
  CreateOvertimeRequestDto,
  OvertimeRequestDto,
  RejectRequestDto,
} from './dto/requests.dto';
import { OvertimeRequestQueries } from './overtime-request.queries';
import { AttendanceQueries } from './attendance.queries';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';

@Injectable()
export class OvertimeRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly overtimeRequestQueries: OvertimeRequestQueries,
    private readonly attendanceQueries: AttendanceQueries,
  ) {}

  async submit(input: CreateOvertimeRequestDto, user: CurrentUser): Promise<OvertimeRequestDto> {
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    if (getToday(startAt) !== input.workDate || getToday(endAt) !== input.workDate) {
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_INVALID_DATE,
        'The OT must be on the work date',
      );
    }
    if (startAt >= endAt) {
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_INVALID_TIME,
        'The OT end must be after its start',
      );
    }
    await this.attendanceQueries.refuseOutsideEmployment(employeeId, input.workDate);
    const approver = await getApprover(this.prisma, user);
    const request = await this.prisma.transaction(async () => {
      // One submission per employee at a time, so two overlapping requests cannot both pass.
      await takeLock(this.prisma, LockArea.OVERTIME, employeeId);
      const overlap = await this.prisma.overtimeRequest.findFirst({
        where: {
          employeeId,
          status: { in: [OvertimeRequestStatus.PENDING, OvertimeRequestStatus.APPROVED] },
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
        select: { id: true },
      });
      if (overlap !== null) {
        throw new BusinessException(
          AttendanceErrorCode.REQUEST_OVERLAP,
          'The OT overlaps another pending or approved request',
        );
      }
      const created = await this.prisma.overtimeRequest.create({
        data: {
          employeeId,
          workDate: parseDay(input.workDate),
          startAt,
          endAt,
          reason: input.reason,
        },
      });
      await this.auditLog.record({
        actorAccountId: approver.accountId,
        action: AuditAction.CREATE,
        entityType: AuditEntityType.OVERTIME_REQUEST,
        entityId: created.id,
        employeeId,
        changes: [
          { field: 'status', old: null, new: created.status },
          { field: 'workDate', old: null, new: input.workDate },
          { field: 'startAt', old: null, new: startAt.toISOString() },
          { field: 'endAt', old: null, new: endAt.toISOString() },
          { field: 'reason', old: null, new: created.reason },
        ],
      });
      return created;
    });
    return this.overtimeRequestQueries.get(request.id, approver);
  }

  async cancel(id: string, user: CurrentUser): Promise<OvertimeRequestDto> {
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    const request = await this.find(id);
    if (request.employeeId !== employeeId) throw new NotFoundException('No such request');
    const approver = await getApprover(this.prisma, user);
    return this.close(request, approver, { status: OvertimeRequestStatus.CANCELLED });
  }

  async approve(id: string, user: CurrentUser): Promise<OvertimeRequestDto> {
    const approver = await getApprover(this.prisma, user);
    const request = await this.find(id);
    if (request.status !== OvertimeRequestStatus.PENDING)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    refuseUndecidable(approver, request.employeeId);
    const selfApproved = isSelfApproval(approver, request.employeeId);
    return this.close(
      request,
      approver,
      {
        status: OvertimeRequestStatus.APPROVED,
        decidedByAccountId: approver.accountId,
        decidedAt: new Date(),
        selfApproved,
      },
      [{ field: 'selfApproved', old: false, new: selfApproved }],
    );
  }

  async reject(
    id: string,
    input: RejectRequestDto,
    user: CurrentUser,
  ): Promise<OvertimeRequestDto> {
    const approver = await getApprover(this.prisma, user);
    const request = await this.find(id);
    if (request.status !== OvertimeRequestStatus.PENDING)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    refuseUndecidable(approver, request.employeeId);
    return this.close(
      request,
      approver,
      {
        status: OvertimeRequestStatus.REJECTED,
        rejectionReason: input.reason,
        decidedByAccountId: approver.accountId,
        decidedAt: new Date(),
      },
      [{ field: 'rejectionReason', old: null, new: input.reason }],
    );
  }

  private async close(
    request: OvertimeRequest,
    approver: Approver,
    data: Prisma.OvertimeRequestUncheckedUpdateManyInput,
    extra: readonly AuditChange[] = [],
  ): Promise<OvertimeRequestDto> {
    const saved = await this.prisma.transaction(async () => {
      const result = await this.prisma.overtimeRequest.updateMany({
        where: { id: request.id, status: OvertimeRequestStatus.PENDING },
        data,
      });
      if (result.count === 0)
        throw new BusinessException(
          AttendanceErrorCode.REQUEST_NOT_PENDING,
          'The request is no longer pending',
        );
      const closed = await this.prisma.overtimeRequest.findUniqueOrThrow({
        where: { id: request.id },
      });
      await this.auditLog.record({
        actorAccountId: approver.accountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.OVERTIME_REQUEST,
        entityId: request.id,
        employeeId: request.employeeId,
        changes: [{ field: 'status', old: request.status, new: closed.status }, ...extra],
      });
      return closed;
    });
    return this.overtimeRequestQueries.get(saved.id, approver);
  }

  private async find(id: string): Promise<OvertimeRequest> {
    const request = await this.prisma.overtimeRequest.findUnique({ where: { id } });
    if (request === null) throw new NotFoundException('No such request');
    return request;
  }
}
