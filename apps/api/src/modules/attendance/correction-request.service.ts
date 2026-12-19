import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { formatDay, parseDay, toDayFilter } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, CorrectionRequestStatus } from '@api/generated/prisma/enums';
import {
  AdministrationService,
  type Approver,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.service';
import { EmployeesService, getRequestSearch } from '@api/modules/employees/employees.service';
import { AttendanceErrorCode } from './attendance.errors';
import { AttendanceService } from './attendance.service';
import { refuseInvalidTimes, refuseOwnRequest } from './helpers/request-rules';
import type {
  AttendanceRequestSortField,
  CorrectionRequestDto,
  CreateCorrectionRequestDto,
  ListCorrectionRequestsQueryDto,
  RejectRequestDto,
} from './dto/requests.dto';

const WITH_EMPLOYEE = { employee: { select: { code: true, fullName: true } } } as const;
const SORT_COLUMNS: SortColumns<
  AttendanceRequestSortField,
  Prisma.CorrectionRequestOrderByWithRelationInput
> = {
  employeeName: (direction) => ({ employee: { fullName: direction } }),
  workDate: (direction) => ({ workDate: direction }),
  reason: (direction) => ({ reason: direction }),
  status: (direction) => ({ status: direction }),
  createdAt: (direction) => ({ createdAt: direction }),
};

type RequestWithEmployee = Prisma.CorrectionRequestGetPayload<{
  include: typeof WITH_EMPLOYEE;
}>;

function toCorrectionRequestDto(
  request: RequestWithEmployee,
  approver: Approver,
): CorrectionRequestDto {
  return {
    id: request.id,
    employeeId: request.employeeId,
    employeeCode: request.employee.code,
    employeeName: request.employee.fullName,
    workDate: formatDay(request.workDate),
    proposedCheckInAt: request.proposedCheckInAt.toISOString(),
    proposedCheckOutAt: request.proposedCheckOutAt?.toISOString() ?? null,
    reason: request.reason,
    status: request.status,
    rejectionReason: request.rejectionReason,
    createdAt: request.createdAt.toISOString(),
    decidedAt: request.decidedAt?.toISOString() ?? null,
    selfApproved: request.selfApproved,
    canDecide:
      request.status === CorrectionRequestStatus.PENDING &&
      canApprove(approver, request.employeeId),
  };
}

@Injectable()
export class CorrectionRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly employees: EmployeesService,
    private readonly administration: AdministrationService,
    private readonly attendance: AttendanceService,
  ) {}

  async submit(
    input: CreateCorrectionRequestDto,
    user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    const employeeId = await this.attendance.requireOwnEmployeeId(user);
    const checkInAt = new Date(input.proposedCheckInAt);
    const checkOutAt = input.proposedCheckOutAt ? new Date(input.proposedCheckOutAt) : null;
    refuseInvalidTimes(input.workDate, checkInAt, checkOutAt);
    await this.attendance.refuseOutsideEmployment(employeeId, input.workDate);
    const approver = await this.administration.getApprover(user);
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
          include: WITH_EMPLOYEE,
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
      return toCorrectionRequestDto(request, approver);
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

  async listOwn(
    query: ListCorrectionRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<CorrectionRequestDto>> {
    const employeeId = await this.attendance.requireOwnEmployeeId(user);
    return this.list(
      { employeeId, ...(await this.getSearch(query, true)) },
      query,
      await this.administration.getApprover(user),
    );
  }

  async listAll(
    query: ListCorrectionRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<CorrectionRequestDto>> {
    return this.list(
      await this.getSearch(query, false),
      query,
      await this.administration.getApprover(user),
    );
  }

  async cancel(id: string, user: CurrentUser): Promise<CorrectionRequestDto> {
    const employeeId = await this.attendance.requireOwnEmployeeId(user);
    const request = await this.find(id);
    if (request.employeeId !== employeeId) throw new NotFoundException('No such request');
    const approver = await this.administration.getApprover(user);
    const cancelled = await this.prisma.$transaction(async (client) => {
      const saved = await this.close(client, request, {
        status: CorrectionRequestStatus.CANCELLED,
      });
      await this.recordStatus(client, request, saved, approver.accountId);
      return saved;
    });
    return toCorrectionRequestDto(cancelled, approver);
  }

  async approve(id: string, user: CurrentUser): Promise<CorrectionRequestDto> {
    const approver = await this.administration.getApprover(user);
    const request = await this.find(id);
    if (request.status !== CorrectionRequestStatus.PENDING)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    refuseOwnRequest(approver, request.employeeId);
    const workDate = formatDay(request.workDate);
    await this.attendance.refuseOutsideEmployment(request.employeeId, workDate);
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
    return toCorrectionRequestDto(approved, approver);
  }

  async reject(
    id: string,
    input: RejectRequestDto,
    user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    const approver = await this.administration.getApprover(user);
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
    return toCorrectionRequestDto(rejected, approver);
  }

  private async list(
    scope: Prisma.CorrectionRequestWhereInput,
    query: ListCorrectionRequestsQueryDto,
    approver: Approver,
  ): Promise<Paged<CorrectionRequestDto>> {
    const where: Prisma.CorrectionRequestWhereInput = {
      ...scope,
      status: { in: query.status },
      workDate: toDayFilter(query),
    };
    const [requests, total] = await Promise.all([
      this.prisma.correctionRequest.findMany({
        where,
        include: WITH_EMPLOYEE,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [
          { status: 'asc' },
          { createdAt: 'desc' },
          { id: 'asc' },
        ]),
        ...getPageWindow(query),
      }),
      this.prisma.correctionRequest.count({ where }),
    ]);
    return Paged.of(
      requests.map((request) => toCorrectionRequestDto(request, approver)),
      total,
      query,
    );
  }

  private async getSearch(
    query: ListCorrectionRequestsQueryDto,
    own: boolean,
  ): Promise<Prisma.CorrectionRequestWhereInput> {
    if (query.q === undefined) {
      return {};
    }
    const { people, inReason } = getRequestSearch(query, own);
    const [employeeIds, ids] = await Promise.all([
      this.employees.findIdsByPerson(query.q, people),
      inReason ? findIdsByText(this.prisma, 'correction_requests', ['reason'], query.q) : [],
    ]);
    return { OR: [{ employeeId: { in: employeeIds } }, { id: { in: ids } }] };
  }

  private async find(id: string): Promise<RequestWithEmployee> {
    const request = await this.prisma.correctionRequest.findUnique({
      where: { id },
      include: WITH_EMPLOYEE,
    });
    if (request === null) throw new NotFoundException('No such request');
    return request;
  }

  private async close(
    client: Prisma.TransactionClient,
    request: RequestWithEmployee,
    data: Prisma.CorrectionRequestUncheckedUpdateManyInput,
  ): Promise<RequestWithEmployee> {
    const result = await client.correctionRequest.updateMany({
      where: { id: request.id, status: CorrectionRequestStatus.PENDING },
      data,
    });
    if (result.count === 0)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    return client.correctionRequest.findUniqueOrThrow({
      where: { id: request.id },
      include: WITH_EMPLOYEE,
    });
  }

  private async recordStatus(
    client: Prisma.TransactionClient,
    before: RequestWithEmployee,
    after: RequestWithEmployee,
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
