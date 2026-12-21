import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { formatDay, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type CorrectionRequest, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, CorrectionRequestStatus } from '@api/generated/prisma/enums';
import { isSelfApproval } from '@api/modules/administration/administration.queries';
import { AttendanceErrorCode } from './attendance.errors';
import { AttendanceService } from './attendance.service';
import { refuseInvalidTimes, refuseOwnRequest } from './helpers/request-rules';
import type {
  CorrectionRequestDto,
  CreateCorrectionRequestDto,
  RejectRequestDto,
} from './dto/requests.dto';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { CorrectionRequestQueries } from './correction-request.queries';
import { AttendanceQueries } from './attendance.queries';

@Injectable()
export class CorrectionRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly attendance: AttendanceService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly attendanceQueries: AttendanceQueries,
    private readonly correctionRequestQueries: CorrectionRequestQueries,
  ) {}

  async submit(
    input: CreateCorrectionRequestDto,
    user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    const checkInAt = new Date(input.proposedCheckInAt);
    const checkOutAt = input.proposedCheckOutAt ? new Date(input.proposedCheckOutAt) : null;
    refuseInvalidTimes(input.workDate, checkInAt, checkOutAt);
    await this.attendanceQueries.refuseOutsideEmployment(employeeId, input.workDate);
    const approver = await this.administrationQueries.getApprover(user);
    try {
      const request = await this.prisma.$transaction(async (client) => {
        const created = await client.correctionRequest.create({
          data: {
            employeeId,
            workDate: parseDay(input.workDate),
            proposedCheckInAt: checkInAt,
            proposedCheckOutAt: checkOutAt,
            reason: input.reason,
          },
        });
        await this.auditLog.record(client, {
          actorAccountId: approver.accountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.CORRECTION_REQUEST,
          entityId: created.id,
          employeeId,
          changes: [
            { field: 'status', old: null, new: created.status },
            { field: 'workDate', old: null, new: input.workDate },
            { field: 'proposedCheckInAt', old: null, new: checkInAt.toISOString() },
            { field: 'proposedCheckOutAt', old: null, new: checkOutAt?.toISOString() ?? null },
            { field: 'reason', old: null, new: created.reason },
          ],
        });
        return created;
      });
      return await this.correctionRequestQueries.get(request.id, approver);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BusinessException(
          AttendanceErrorCode.CORRECTION_PENDING_EXISTS,
          'A correction is already pending for this date',
        );
      }
      throw error;
    }
  }

  async cancel(id: string, user: CurrentUser): Promise<CorrectionRequestDto> {
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    const request = await this.find(id);
    if (request.employeeId !== employeeId) throw new NotFoundException('No such request');
    const approver = await this.administrationQueries.getApprover(user);
    const cancelled = await this.prisma.$transaction(async (client) => {
      const saved = await this.close(client, request, {
        status: CorrectionRequestStatus.CANCELLED,
      });
      await this.recordStatus(client, request, saved, approver.accountId);
      return saved;
    });
    return this.correctionRequestQueries.get(cancelled.id, approver);
  }

  async approve(id: string, user: CurrentUser): Promise<CorrectionRequestDto> {
    const approver = await this.administrationQueries.getApprover(user);
    const request = await this.find(id);
    if (request.status !== CorrectionRequestStatus.PENDING)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    refuseOwnRequest(approver, request.employeeId);
    const workDate = formatDay(request.workDate);
    await this.attendanceQueries.refuseOutsideEmployment(request.employeeId, workDate);
    const selfApproved = isSelfApproval(approver, request.employeeId);
    const approved = await this.prisma.$transaction(async (client) => {
      const saved = await this.close(client, request, {
        status: CorrectionRequestStatus.APPROVED,
        decidedByAccountId: approver.accountId,
        decidedAt: new Date(),
        selfApproved,
      });
      await this.attendance.saveCorrection(
        client,
        {
          employeeId: request.employeeId,
          workDate,
          checkInAt: request.proposedCheckInAt,
          checkOutAt: request.proposedCheckOutAt,
          note: request.reason,
        },
        approver,
      );
      await this.recordStatus(client, request, saved, approver.accountId, [
        { field: 'selfApproved', old: false, new: selfApproved },
      ]);
      return saved;
    });
    return this.correctionRequestQueries.get(approved.id, approver);
  }

  async reject(
    id: string,
    input: RejectRequestDto,
    user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    const approver = await this.administrationQueries.getApprover(user);
    const request = await this.find(id);
    if (request.status !== CorrectionRequestStatus.PENDING)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    refuseOwnRequest(approver, request.employeeId);
    const rejected = await this.prisma.$transaction(async (client) => {
      const saved = await this.close(client, request, {
        status: CorrectionRequestStatus.REJECTED,
        rejectionReason: input.reason,
        decidedByAccountId: approver.accountId,
        decidedAt: new Date(),
      });
      await this.recordStatus(client, request, saved, approver.accountId, [
        { field: 'rejectionReason', old: null, new: input.reason },
      ]);
      return saved;
    });
    return this.correctionRequestQueries.get(rejected.id, approver);
  }

  private async find(id: string): Promise<CorrectionRequest> {
    const request = await this.prisma.correctionRequest.findUnique({ where: { id } });
    if (request === null) throw new NotFoundException('No such request');
    return request;
  }

  private async close(
    client: Prisma.TransactionClient,
    request: CorrectionRequest,
    data: Prisma.CorrectionRequestUncheckedUpdateManyInput,
  ): Promise<CorrectionRequest> {
    const result = await client.correctionRequest.updateMany({
      where: { id: request.id, status: CorrectionRequestStatus.PENDING },
      data,
    });
    if (result.count === 0)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    return client.correctionRequest.findUniqueOrThrow({ where: { id: request.id } });
  }

  private async recordStatus(
    client: Prisma.TransactionClient,
    before: CorrectionRequest,
    after: CorrectionRequest,
    actorAccountId: string | null,
    extra: readonly AuditChange[] = [],
  ): Promise<void> {
    await this.auditLog.record(client, {
      actorAccountId,
      action: AuditAction.UPDATE,
      entityType: AuditEntityType.CORRECTION_REQUEST,
      entityId: before.id,
      employeeId: before.employeeId,
      changes: [{ field: 'status', old: before.status, new: after.status }, ...extra],
    });
  }
}
