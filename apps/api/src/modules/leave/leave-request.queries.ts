import { Injectable, NotFoundException } from '@nestjs/common';
import { type Approver, canApprove } from '@api/common/auth/approver';
import { findOwnEmployeeId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { ROLES } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, formatHalfDays, getToday, parseDay } from '@api/common/datetime/date';
import { type LeavePeriod, getDayPart, toPeriod } from '@api/common/datetime/leave-period';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { LeaveRequest, Prisma } from '@api/generated/prisma/client';
import { LeaveRequestStatus } from '@api/generated/prisma/enums';
import { countHalfDays, isValidPeriod } from './helpers/leave-days';
import { type LeaveTypeInfo, toLeaveTypeInfo, LeaveTypeQueries } from './leave-type.queries';
import { type LeaveProfile, LeaveProfileQueries } from './leave-profile.queries';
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

interface Viewer {
  readonly approver: Approver;
  readonly own: boolean;
  readonly today: string;
}

export function getYear(day: string): number {
  return Number(day.slice(0, 4));
}

export function getExpiry(): string {
  return new Date(Date.now() + LINK_VALID_SECONDS * 1000).toISOString();
}

export function getAttachmentFolder(requestId: string): string {
  return `leave-requests/${requestId}/`;
}

/** A late request is sent after its last day, so its file can still be added until it is decided. */
export function isOpenForAttachment(
  { status, endDate }: Pick<LeaveRequest, 'status' | 'endDate'>,
  today: string,
): boolean {
  return (
    status === LeaveRequestStatus.PENDING ||
    (status === LeaveRequestStatus.APPROVED && today <= formatDay(endDate))
  );
}

export function getAttachmentKey(requestId: string): string {
  return `${getAttachmentFolder(requestId)}attachment`;
}

@Injectable()
export class LeaveRequestQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileService,
    private readonly leaveProfileQueries: LeaveProfileQueries,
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
    const balance = await this.entitlementQueries.getBalance(profile, getYear(period.startDate));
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
      approver: await getApprover(this.prisma, user),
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
      approver: await getApprover(this.prisma, user),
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
      own ? [] : findIdsByText(this.prisma, 'employees', ['full_name', 'code'], query.q),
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
          viewer.own && type.attachmentsAllowed && isOpenForAttachment(request, viewer.today),
      };
    });
  }

  private toHistory(
    request: RequestWithDetails,
    names: ReadonlyMap<string, string>,
  ): LeaveRequestHistoryItemDto[] {
    const getName = (accountId: string | null) =>
      accountId === null ? null : (names.get(accountId) ?? null);
    const autoApproved = request.decidedAt !== null && request.decidedByAccountId === null;
    const history: LeaveRequestHistoryItemDto[] = [];
    if (!autoApproved) {
      history.push({
        status: LeaveRequestStatus.PENDING,
        at: request.createdAt.toISOString(),
        byName: request.employee.fullName,
        note: null,
        cancelCause: null,
      });
    }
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
    const accounts = await this.prisma.userAccount.findMany({
      where: { id: { in: accountIds } },
      select: { id: true, employeeId: true, email: true },
    });
    const employees = await this.prisma.employee.findMany({
      where: { id: { in: accounts.flatMap(({ employeeId }) => employeeId ?? []) } },
      select: { id: true, fullName: true },
    });
    const nameByEmployee = new Map(employees.map(({ id, fullName }) => [id, fullName]));
    return new Map(
      accounts.map(({ id, employeeId, email }) => [
        id,
        (employeeId === null ? undefined : nameByEmployee.get(employeeId)) ?? email,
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
      user.role === ROLES.ADMIN ? null : await findOwnEmployeeId(this.prisma, user);
    const profile = employeeId === null ? null : await this.leaveProfileQueries.find(employeeId);
    if (profile === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return profile;
  }
}
