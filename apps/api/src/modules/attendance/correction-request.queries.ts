import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, toDayFilter } from '@api/common/datetime/date';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import { CorrectionRequestStatus } from '@api/generated/prisma/enums';
import { type Approver, canApprove } from '@api/modules/administration/administration.queries';
import type {
  AttendanceRequestSortField,
  CorrectionRequestDto,
  ListCorrectionRequestsQueryDto,
} from './dto/requests.dto';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { EmployeesQueries } from '@api/modules/employees/employees.queries';
import { AttendanceQueries } from './attendance.queries';

export const WITH_EMPLOYEE = { employee: { select: { code: true, fullName: true } } } as const;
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

export type RequestWithEmployee = Prisma.CorrectionRequestGetPayload<{
  include: typeof WITH_EMPLOYEE;
}>;

export function toCorrectionRequestDto(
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
export class CorrectionRequestQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly employeesQueries: EmployeesQueries,
    private readonly attendanceQueries: AttendanceQueries,
  ) {}

  async listOwn(
    query: ListCorrectionRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<CorrectionRequestDto>> {
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    return this.list(
      { employeeId, ...(await this.getSearch(query, true)) },
      query,
      await this.administrationQueries.getApprover(user),
    );
  }

  async listAll(
    query: ListCorrectionRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<CorrectionRequestDto>> {
    return this.list(
      await this.getSearch(query, false),
      query,
      await this.administrationQueries.getApprover(user),
    );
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
    // Every own request has the same name, so a match in it says nothing.
    const [employeeIds, ids] = await Promise.all([
      own ? [] : this.employeesQueries.findIdsByPerson(query.q),
      findIdsByText(this.prisma, 'correction_requests', ['reason'], query.q),
    ]);
    return { OR: [{ employeeId: { in: employeeIds } }, { id: { in: ids } }] };
  }

  async get(id: string, viewer: Approver): Promise<CorrectionRequestDto> {
    const request = await this.prisma.correctionRequest.findUnique({
      where: { id },
      include: WITH_EMPLOYEE,
    });
    if (request === null) throw new NotFoundException('No such request');
    return toCorrectionRequestDto(request, viewer);
  }
}
