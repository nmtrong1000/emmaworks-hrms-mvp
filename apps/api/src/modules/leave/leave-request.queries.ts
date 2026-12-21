import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, formatHalfDays, getToday, listDays, parseDay } from '@api/common/datetime/date';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { Prisma } from '@api/generated/prisma/client';
import { LeaveRequestStatus } from '@api/generated/prisma/enums';
import { type Approver, canApprove } from '@api/modules/administration/administration.queries';
import {
  LeaveDayPart,
  type LeavePeriod,
  countHalfDays,
  getDayPart,
  isValidPeriod,
} from './helpers/leave-days';
import { type LeaveTypeInfo, toLeaveTypeInfo, LeaveTypeQueries } from './leave-type.queries';
import { type LeaveProfile, EmployeesQueries } from '@api/modules/employees/employees.queries';
import {
  type AttachmentDownloadLinkDto,
  EntitlementStatus,
  type LeaveDayCountDto,
  type LeaveDayListDto,
  type LeavePeriodDto,
  type LeaveRequestDto,
  type LeaveRequestHistoryItemDto,
  type LeaveRequestSortField,
  type ListLeaveRequestsQueryDto,
} from './dto/leave.dto';
import { LeaveErrorCode } from './leave.errors';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { EntitlementQueries } from './entitlement.queries';

export const WITH_DETAILS = {
  employee: { select: { code: true, fullName: true } },
  leaveType: true,
} as const satisfies Prisma.LeaveRequestInclude;
export type RequestWithDetails = Prisma.LeaveRequestGetPayload<{ include: typeof WITH_DETAILS }>;

const SORT_COLUMNS: SortColumns<
  LeaveRequestSortField,
  Prisma.LeaveRequestOrderByWithRelationInput
> = {
  employeeName: (direction) => ({ employee: { fullName: direction } }),
  leaveTypeName: (direction) => ({ leaveType: { name: direction } }),
  startDate: (direction) => ({ startDate: direction }),
  reason: (direction) => ({ reason: direction }),
  status: (direction) => ({ status: direction }),
  createdAt: (direction) => ({ createdAt: direction }),
};

export const OPEN_STATUSES = [LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED];

export interface ApprovedLeaveDay {
  readonly employeeId: string;
  readonly date: string;
  readonly part: LeaveDayPart;
  readonly leaveTypeId: string;
  readonly leaveTypeName: string;
  readonly paid: boolean;
}

interface Viewer {
  readonly approver: Approver;
  readonly own: boolean;
  readonly today: string;
}

export function getYear(day: string): number {
  return Number(day.slice(0, 4));
}

export function toPeriod(request: {
  readonly startDate: Date;
  readonly startHalf: LeavePeriod['startHalf'];
  readonly endDate: Date;
  readonly endHalf: LeavePeriod['endHalf'];
}): LeavePeriod {
  return {
    startDate: formatDay(request.startDate),
    startHalf: request.startHalf,
    endDate: formatDay(request.endDate),
    endHalf: request.endHalf,
  };
}

export function getExpiry(): string {
  return new Date(Date.now() + LINK_VALID_SECONDS * 1000).toISOString();
}

export function getAttachmentFolder(requestId: string): string {
  return `leave-requests/${requestId}/`;
}

export function getAttachmentKey(requestId: string): string {
  return `${getAttachmentFolder(requestId)}attachment`;
}

@Injectable()
export class LeaveRequestQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly employeesQueries: EmployeesQueries,
    private readonly leaveTypeQueries: LeaveTypeQueries,
    private readonly entitlementQueries: EntitlementQueries,
  ) {}

  async countDays(input: LeavePeriodDto, user: CurrentUser): Promise<LeaveDayCountDto> {
    const profile = await this.requireOwnProfile(user);
    const type = await this.findType(input.leaveTypeId);
    const period: LeavePeriod = input;
    this.refuseInvalidPeriod(period);
    const halfDays = countHalfDays(
      period,
      await this.entitlementQueries.getWorkingDates(period.startDate, period.endDate),
    );
    if (!type.isAnnual || getYear(period.startDate) !== getYear(period.endDate)) {
      return { days: formatHalfDays(halfDays), availableAfterDays: null };
    }
    const balance = await this.entitlementQueries.getBalance(
      this.prisma,
      profile,
      getYear(period.startDate),
    );
    return {
      days: formatHalfDays(halfDays),
      availableAfterDays:
        balance.status === EntitlementStatus.CALCULATED
          ? formatHalfDays(balance.available - halfDays)
          : null,
    };
  }

  async listOwn(
    query: ListLeaveRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<LeaveRequestDto>> {
    const profile = await this.requireOwnProfile(user);
    const viewer = {
      approver: await this.administrationQueries.getApprover(user),
      own: true,
      today: getToday(),
    };
    return this.list(
      { ...this.getFilter(query), employeeId: profile.id, ...(await this.getSearch(query, true)) },
      query,
      viewer,
    );
  }

  async listAll(
    query: ListLeaveRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<LeaveRequestDto>> {
    const viewer = {
      approver: await this.administrationQueries.getApprover(user),
      own: false,
      today: getToday(),
    };
    return this.list(
      {
        ...this.getFilter(query),
        employeeId: query.employeeId,
        ...(await this.getSearch(query, false)),
      },
      query,
      viewer,
    );
  }

  async listLeaveDays(date: string): Promise<LeaveDayListDto> {
    const day = parseDay(date);
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        status: LeaveRequestStatus.APPROVED,
        startDate: { lte: day },
        endDate: { gte: day },
      },
      include: { leaveType: { select: { name: true } } },
      orderBy: { startDate: 'asc' },
    });
    const items = requests.flatMap((request) => {
      const part = getDayPart(toPeriod(request), date);
      return part === null
        ? []
        : [
            {
              employeeId: request.employeeId,
              leaveRequestId: request.id,
              leaveTypeName: request.leaveType.name,
              part,
            },
          ];
    });
    return { date, items };
  }

  /** One item per employee, day and request, weekends and public holidays included. */
  async listApprovedLeaveDays(
    from: string,
    to: string,
    employeeId?: string,
  ): Promise<ApprovedLeaveDay[]> {
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        employeeId,
        status: LeaveRequestStatus.APPROVED,
        startDate: { lte: parseDay(to) },
        endDate: { gte: parseDay(from) },
      },
      select: {
        employeeId: true,
        startDate: true,
        startHalf: true,
        endDate: true,
        endHalf: true,
        leaveType: { select: { id: true, name: true, paid: true } },
      },
      orderBy: [{ leaveType: { sortOrder: 'asc' } }, { startDate: 'asc' }, { id: 'asc' }],
    });
    return requests.flatMap((request) => {
      const period = toPeriod(request);
      const first = period.startDate > from ? period.startDate : from;
      const last = period.endDate < to ? period.endDate : to;
      return listDays(first, last).flatMap((date) => {
        const part = getDayPart(period, date);
        return part === null
          ? []
          : [
              {
                employeeId: request.employeeId,
                date,
                part,
                leaveTypeId: request.leaveType.id,
                leaveTypeName: request.leaveType.name,
                paid: request.leaveType.paid,
              },
            ];
      });
    });
  }

  countPendingBetween(from: string, to: string): Promise<number> {
    return this.prisma.leaveRequest.count({
      where: {
        status: LeaveRequestStatus.PENDING,
        startDate: { lte: parseDay(to) },
        endDate: { gte: parseDay(from) },
      },
    });
  }

  async createOwnDownloadLink(id: string, user: CurrentUser): Promise<AttachmentDownloadLinkDto> {
    const profile = await this.requireOwnProfile(user);
    const request = await this.find(id);
    if (request.employeeId !== profile.id) {
      throw new NotFoundException('No such request');
    }
    return this.createDownloadLink(request);
  }

  async createDownloadLinkForHr(id: string): Promise<AttachmentDownloadLinkDto> {
    return this.createDownloadLink(await this.find(id));
  }

  private async list(
    where: Prisma.LeaveRequestWhereInput,
    query: ListLeaveRequestsQueryDto,
    viewer: Viewer,
  ): Promise<Paged<LeaveRequestDto>> {
    const [requests, total] = await Promise.all([
      this.prisma.leaveRequest.findMany({
        where,
        include: WITH_DETAILS,
        // Pending first, then newest first, as the other approval lists.
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [
          { status: 'asc' },
          { createdAt: 'desc' },
          { id: 'asc' },
        ]),
        ...getPageWindow(query),
      }),
      this.prisma.leaveRequest.count({ where }),
    ]);
    return Paged.of(await this.toDtos(requests, viewer), total, query);
  }

  private getFilter(query: ListLeaveRequestsQueryDto): Prisma.LeaveRequestWhereInput {
    return {
      status: { in: query.status },
      leaveTypeId: { in: query.leaveTypeId },
      endDate: query.from === undefined ? undefined : { gte: parseDay(query.from) },
      startDate: query.to === undefined ? undefined : { lte: parseDay(query.to) },
    };
  }

  private async getSearch(
    query: ListLeaveRequestsQueryDto,
    own: boolean,
  ): Promise<Prisma.LeaveRequestWhereInput> {
    if (query.q === undefined) {
      return {};
    }
    // Every own request has the same name, so a match in it says nothing.
    const [employeeIds, ids] = await Promise.all([
      own ? [] : this.employeesQueries.findIdsByPerson(query.q),
      findIdsByText(this.prisma, 'leave_requests', ['reason'], query.q),
    ]);
    return { OR: [{ employeeId: { in: employeeIds } }, { id: { in: ids } }] };
  }

  async toDtos(
    requests: readonly RequestWithDetails[],
    viewer: Viewer,
  ): Promise<LeaveRequestDto[]> {
    if (requests.length === 0) {
      return [];
    }
    const from = requests.map((r) => formatDay(r.startDate)).sort()[0];
    const to =
      requests
        .map((r) => formatDay(r.endDate))
        .sort()
        .at(-1) ?? from;
    const workingDates = await this.entitlementQueries.getWorkingDates(from, to);
    const names = await this.findActorNames(requests);
    return requests.map((request) => {
      const type = toLeaveTypeInfo(request.leaveType);
      const period = toPeriod(request);
      const open = OPEN_STATUSES.some((status) => status === request.status);
      return {
        id: request.id,
        employeeId: request.employeeId,
        employeeCode: request.employee.code,
        employeeName: request.employee.fullName,
        leaveTypeId: request.leaveTypeId,
        leaveTypeName: request.leaveType.name,
        paid: request.leaveType.paid,
        ...period,
        days: formatHalfDays(countHalfDays(period, workingDates)),
        reason: request.reason,
        status: request.status,
        rejectionReason: request.rejectionReason,
        selfApproved: request.selfApproved,
        history: this.toHistory(request, names),
        attachment:
          request.attachmentFileName === null
            ? null
            : {
                fileName: request.attachmentFileName,
                contentType: request.attachmentContentType ?? '',
                sizeBytes: request.attachmentSizeBytes ?? 0,
                uploadedAt: (request.attachmentUploadedAt ?? request.createdAt).toISOString(),
              },
        createdAt: request.createdAt.toISOString(),
        canDecide:
          !viewer.own &&
          request.status === LeaveRequestStatus.PENDING &&
          canApprove(viewer.approver, request.employeeId),
        canCancel: viewer.own
          ? this.canCancelOwn(request, viewer.today)
          : request.status === LeaveRequestStatus.APPROVED &&
            canApprove(viewer.approver, request.employeeId),
        canUploadAttachment:
          viewer.own && open && type.attachmentsAllowed && viewer.today <= period.endDate,
      };
    });
  }

  private toHistory(
    request: RequestWithDetails,
    names: ReadonlyMap<string, string>,
  ): LeaveRequestHistoryItemDto[] {
    const getName = (accountId: string | null) =>
      accountId === null ? null : (names.get(accountId) ?? null);
    const history: LeaveRequestHistoryItemDto[] = [
      {
        status: LeaveRequestStatus.PENDING,
        at: request.createdAt.toISOString(),
        byName: request.employee.fullName,
        note: null,
        cancelCause: null,
      },
    ];
    if (request.decidedAt !== null) {
      const approved = request.rejectionReason === null;
      history.push({
        status: approved ? LeaveRequestStatus.APPROVED : LeaveRequestStatus.REJECTED,
        at: request.decidedAt.toISOString(),
        byName: getName(request.decidedByAccountId),
        note: request.rejectionReason,
        cancelCause: null,
      });
    }
    if (request.cancelledAt !== null) {
      history.push({
        status: LeaveRequestStatus.CANCELLED,
        at: request.cancelledAt.toISOString(),
        byName: getName(request.cancelledByAccountId),
        note: null,
        cancelCause: request.cancelCause,
      });
    }
    return history;
  }

  private async findActorNames(
    requests: readonly RequestWithDetails[],
  ): Promise<Map<string, string>> {
    const accountIds = [
      ...new Set(
        requests
          .flatMap((r) => [r.decidedByAccountId, r.cancelledByAccountId])
          .filter((id): id is string => id !== null),
      ),
    ];
    if (accountIds.length === 0) {
      return new Map();
    }
    const owners = await this.administrationQueries.findAccountOwners(accountIds);
    const employeeIds = [...owners.values()].flatMap(({ employeeId }) => employeeId ?? []);
    const employeeNames = await this.employeesQueries.findNames(employeeIds);
    return new Map(
      [...owners].map(([accountId, owner]) => [
        accountId,
        (owner.employeeId === null ? undefined : employeeNames.get(owner.employeeId)) ??
          owner.email,
      ]),
    );
  }

  canCancelOwn(request: RequestWithDetails, today: string): boolean {
    return (
      request.status === LeaveRequestStatus.PENDING ||
      (request.status === LeaveRequestStatus.APPROVED && today < formatDay(request.startDate))
    );
  }

  refuseInvalidPeriod(period: LeavePeriod): void {
    if (!isValidPeriod(period)) {
      throw new BusinessException(
        LeaveErrorCode.INVALID_PERIOD,
        'The end is before the start, or a one-day request runs from afternoon to morning',
      );
    }
  }

  private async createDownloadLink(
    request: RequestWithDetails,
  ): Promise<AttachmentDownloadLinkDto> {
    if (request.attachmentFileName === null) {
      throw new NotFoundException('The request has no attachment');
    }
    const url = await this.files.createDownloadUrl(
      getAttachmentKey(request.id),
      request.attachmentFileName,
    );
    return { url, expiresAt: getExpiry() };
  }

  async find(id: string): Promise<RequestWithDetails> {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: WITH_DETAILS,
    });
    if (request === null) {
      throw new NotFoundException('No such request');
    }
    return request;
  }

  async findType(id: string): Promise<LeaveTypeInfo> {
    const type = await this.leaveTypeQueries.findTypeInfo(id);
    if (type === null) {
      throw new NotFoundException('No such leave type');
    }
    return type;
  }

  async requireOwnProfile(user: CurrentUser): Promise<LeaveProfile> {
    const employeeId =
      user.role === Role.ADMIN ? null : await this.administrationQueries.getEmployeeIdOf(user);
    const profile =
      employeeId === null ? null : await this.employeesQueries.findLeaveProfile(employeeId);
    if (profile === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return profile;
  }
}
