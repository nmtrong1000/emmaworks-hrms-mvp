import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, getToday, parseDay, toDayFilter } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, OvertimeRequestStatus } from '@api/generated/prisma/enums';
import {
  AdministrationService,
  type Approver,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.service';
import {
  CalendarDayType,
  WorkingCalendarService,
} from '@api/modules/administration/working-calendar.service';
import { EmployeesService, getRequestSearch } from '@api/modules/employees/employees.service';
import { AttendanceErrorCode } from './attendance.errors';
import { AttendanceService } from './attendance.service';
import { type CheckTimes, getCountedMinutes } from './helpers/overtime';
import { refuseOwnRequest } from './helpers/request-rules';
import type {
  AttendanceRequestSortField,
  CreateOvertimeRequestDto,
  ListOvertimeRequestsQueryDto,
  OvertimeGroup,
  OvertimeRequestDto,
  RejectRequestDto,
} from './dto/requests.dto';

const WITH_EMPLOYEE = { employee: { select: { code: true, fullName: true } } } as const;
const SORT_COLUMNS: SortColumns<
  AttendanceRequestSortField,
  Prisma.OvertimeRequestOrderByWithRelationInput
> = {
  employeeName: (direction) => ({ employee: { fullName: direction } }),
  workDate: (direction) => ({ workDate: direction }),
  reason: (direction) => ({ reason: direction }),
  status: (direction) => ({ status: direction }),
  createdAt: (direction) => ({ createdAt: direction }),
};

type RequestWithEmployee = Prisma.OvertimeRequestGetPayload<{ include: typeof WITH_EMPLOYEE }>;

const GROUP_OF_DAY: Readonly<Record<CalendarDayType, OvertimeGroup>> = {
  [CalendarDayType.WORKING_DAY]: 'WEEKDAY',
  [CalendarDayType.REST_DAY]: 'REST_DAY',
  [CalendarDayType.DAY_OFF]: 'PUBLIC_HOLIDAY',
};

function toOvertimeRequestDto(
  request: RequestWithEmployee,
  approver: Approver,
  record: CheckTimes | undefined,
  dayType: CalendarDayType,
): OvertimeRequestDto {
  return {
    id: request.id,
    employeeId: request.employeeId,
    employeeCode: request.employee.code,
    employeeName: request.employee.fullName,
    workDate: formatDay(request.workDate),
    startAt: request.startAt.toISOString(),
    endAt: request.endAt.toISOString(),
    reason: request.reason,
    status: request.status,
    rejectionReason: request.rejectionReason,
    createdAt: request.createdAt.toISOString(),
    decidedAt: request.decidedAt?.toISOString() ?? null,
    selfApproved: request.selfApproved,
    canDecide:
      request.status === OvertimeRequestStatus.PENDING && canApprove(approver, request.employeeId),
    countedMinutes:
      request.status === OvertimeRequestStatus.APPROVED ? getCountedMinutes(request, record) : 0,
    group: GROUP_OF_DAY[dayType],
  };
}

@Injectable()
export class OvertimeRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly employees: EmployeesService,
    private readonly administration: AdministrationService,
    private readonly attendance: AttendanceService,
    private readonly calendar: WorkingCalendarService,
  ) {}

  async submit(input: CreateOvertimeRequestDto, user: CurrentUser): Promise<OvertimeRequestDto> {
    const employeeId = await this.attendance.requireOwnEmployeeId(user);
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
    await this.attendance.refuseOutsideEmployment(employeeId, input.workDate);
    const approver = await this.administration.getApprover(user);
    const request = await this.prisma.$transaction(async (client) => {
      // One submission per employee at a time, so two overlapping requests cannot both pass.
      await client.$queryRaw`SELECT id FROM hrms.employees WHERE id = ${employeeId}::uuid FOR UPDATE`;
      const overlap = await client.overtimeRequest.findFirst({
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
      const created = await client.overtimeRequest.create({
        data: {
          employeeId,
          workDate: parseDay(input.workDate),
          startAt,
          endAt,
          reason: input.reason,
        },
        include: WITH_EMPLOYEE,
      });
      await this.auditLog.record(client, {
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
    const [dto] = await this.listOvertimeRequestDtos([request], approver);
    return dto;
  }

  async listOwn(
    query: ListOvertimeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<OvertimeRequestDto>> {
    const employeeId = await this.attendance.requireOwnEmployeeId(user);
    return this.list(
      { employeeId, ...(await this.getSearch(query, true)) },
      query,
      await this.administration.getApprover(user),
    );
  }

  async listAll(
    query: ListOvertimeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<OvertimeRequestDto>> {
    return this.list(
      await this.getSearch(query, false),
      query,
      await this.administration.getApprover(user),
    );
  }

  async cancel(id: string, user: CurrentUser): Promise<OvertimeRequestDto> {
    const employeeId = await this.attendance.requireOwnEmployeeId(user);
    const request = await this.find(id);
    if (request.employeeId !== employeeId) throw new NotFoundException('No such request');
    const approver = await this.administration.getApprover(user);
    return this.close(request, approver, { status: OvertimeRequestStatus.CANCELLED });
  }

  async approve(id: string, user: CurrentUser): Promise<OvertimeRequestDto> {
    const approver = await this.administration.getApprover(user);
    const request = await this.find(id);
    if (request.status !== OvertimeRequestStatus.PENDING)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    refuseOwnRequest(approver, request.employeeId);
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
    const approver = await this.administration.getApprover(user);
    const request = await this.find(id);
    if (request.status !== OvertimeRequestStatus.PENDING)
      throw new BusinessException(
        AttendanceErrorCode.REQUEST_NOT_PENDING,
        'The request is no longer pending',
      );
    refuseOwnRequest(approver, request.employeeId);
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
    request: RequestWithEmployee,
    approver: Approver,
    data: Prisma.OvertimeRequestUncheckedUpdateManyInput,
    extra: readonly AuditChange[] = [],
  ): Promise<OvertimeRequestDto> {
    const saved = await this.prisma.$transaction(async (client) => {
      const result = await client.overtimeRequest.updateMany({
        where: { id: request.id, status: OvertimeRequestStatus.PENDING },
        data,
      });
      if (result.count === 0)
        throw new BusinessException(
          AttendanceErrorCode.REQUEST_NOT_PENDING,
          'The request is no longer pending',
        );
      const closed = await client.overtimeRequest.findUniqueOrThrow({
        where: { id: request.id },
        include: WITH_EMPLOYEE,
      });
      await this.auditLog.record(client, {
        actorAccountId: approver.accountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.OVERTIME_REQUEST,
        entityId: request.id,
        employeeId: request.employeeId,
        changes: [{ field: 'status', old: request.status, new: closed.status }, ...extra],
      });
      return closed;
    });
    const [dto] = await this.listOvertimeRequestDtos([saved], approver);
    return dto;
  }

  private async list(
    scope: Prisma.OvertimeRequestWhereInput,
    query: ListOvertimeRequestsQueryDto,
    approver: Approver,
  ): Promise<Paged<OvertimeRequestDto>> {
    const where: Prisma.OvertimeRequestWhereInput = {
      ...scope,
      status: { in: query.status },
      workDate: toDayFilter(query),
    };
    const [requests, total] = await Promise.all([
      this.prisma.overtimeRequest.findMany({
        where,
        include: WITH_EMPLOYEE,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [
          { status: 'asc' },
          { createdAt: 'desc' },
          { id: 'asc' },
        ]),
        ...getPageWindow(query),
      }),
      this.prisma.overtimeRequest.count({ where }),
    ]);
    return Paged.of(await this.listOvertimeRequestDtos(requests, approver), total, query);
  }

  private async getSearch(
    query: ListOvertimeRequestsQueryDto,
    own: boolean,
  ): Promise<Prisma.OvertimeRequestWhereInput> {
    if (query.q === undefined) {
      return {};
    }
    const { people, inReason } = getRequestSearch(query, own);
    const [employeeIds, ids] = await Promise.all([
      this.employees.findIdsByPerson(query.q, people),
      inReason ? findIdsByText(this.prisma, 'overtime_requests', ['reason'], query.q) : [],
    ]);
    return { OR: [{ employeeId: { in: employeeIds } }, { id: { in: ids } }] };
  }

  private async find(id: string): Promise<RequestWithEmployee> {
    const request = await this.prisma.overtimeRequest.findUnique({
      where: { id },
      include: WITH_EMPLOYEE,
    });
    if (request === null) throw new NotFoundException('No such request');
    return request;
  }

  private async listOvertimeRequestDtos(
    requests: readonly RequestWithEmployee[],
    approver: Approver,
  ): Promise<OvertimeRequestDto[]> {
    if (requests.length === 0) return [];
    const dates = requests.map((request) => formatDay(request.workDate)).sort();
    const [days, records] = await Promise.all([
      this.calendar.getDays(dates[0], dates[dates.length - 1]),
      this.prisma.attendanceRecord.findMany({
        where: {
          OR: requests.map(({ employeeId, workDate }) => ({ employeeId, workDate })),
        },
        select: { employeeId: true, workDate: true, checkInAt: true, checkOutAt: true },
      }),
    ]);
    const typeByDate = new Map(days.map((day) => [day.date, day.type]));
    const recordByKey = new Map(
      records.map((record) => [`${record.employeeId} ${formatDay(record.workDate)}`, record]),
    );
    return requests.map((request) => {
      const date = formatDay(request.workDate);
      return toOvertimeRequestDto(
        request,
        approver,
        recordByKey.get(`${request.employeeId} ${date}`),
        typeByDate.get(date) ?? CalendarDayType.WORKING_DAY,
      );
    });
  }
}
