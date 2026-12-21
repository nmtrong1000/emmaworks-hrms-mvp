import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, toDayFilter } from '@api/common/datetime/date';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import { OvertimeRequestStatus } from '@api/generated/prisma/enums';
import { type Approver, canApprove } from '@api/modules/administration/administration.queries';
import {
  CalendarDayType,
  WorkingCalendarQueries,
} from '@api/modules/administration/working-calendar.queries';
import { type CheckTimes, getCountedMinutes } from './helpers/overtime';
import type {
  AttendanceRequestSortField,
  ListOvertimeRequestsQueryDto,
  OvertimeGroup,
  OvertimeRequestDto,
} from './dto/requests.dto';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { EmployeesQueries } from '@api/modules/employees/employees.queries';
import { AttendanceQueries } from './attendance.queries';

export const WITH_EMPLOYEE = { employee: { select: { code: true, fullName: true } } } as const;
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

export type RequestWithEmployee = Prisma.OvertimeRequestGetPayload<{
  include: typeof WITH_EMPLOYEE;
}>;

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
export class OvertimeRequestQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly workingCalendarQueries: WorkingCalendarQueries,
    private readonly employeesQueries: EmployeesQueries,
    private readonly attendanceQueries: AttendanceQueries,
  ) {}

  async listOwn(
    query: ListOvertimeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<OvertimeRequestDto>> {
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    return this.list(
      { employeeId, ...(await this.getSearch(query, true)) },
      query,
      await this.administrationQueries.getApprover(user),
    );
  }

  async listAll(
    query: ListOvertimeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<OvertimeRequestDto>> {
    return this.list(
      await this.getSearch(query, false),
      query,
      await this.administrationQueries.getApprover(user),
    );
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
    // Every own request has the same name, so a match in it says nothing.
    const [employeeIds, ids] = await Promise.all([
      own ? [] : this.employeesQueries.findIdsByPerson(query.q),
      findIdsByText(this.prisma, 'overtime_requests', ['reason'], query.q),
    ]);
    return { OR: [{ employeeId: { in: employeeIds } }, { id: { in: ids } }] };
  }

  private async listOvertimeRequestDtos(
    requests: readonly RequestWithEmployee[],
    approver: Approver,
  ): Promise<OvertimeRequestDto[]> {
    if (requests.length === 0) return [];
    const dates = requests.map((request) => formatDay(request.workDate)).sort();
    const [days, records] = await Promise.all([
      this.workingCalendarQueries.getDays(dates[0], dates[dates.length - 1]),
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

  async get(id: string, viewer: Approver): Promise<OvertimeRequestDto> {
    const request = await this.prisma.overtimeRequest.findUnique({
      where: { id },
      include: WITH_EMPLOYEE,
    });
    if (request === null) throw new NotFoundException('No such request');
    const [dto] = await this.listOvertimeRequestDtos([request], viewer);
    return dto;
  }
}
