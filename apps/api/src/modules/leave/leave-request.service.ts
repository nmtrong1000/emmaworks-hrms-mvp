import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import type { DatabaseClient } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, formatHalfDays, getToday, listDays, parseDay } from '@api/common/datetime/date';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import type { Prisma } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  ContractType,
  EmployeeStatus,
  LeaveCancelCause,
  LeaveRequestStatus,
} from '@api/generated/prisma/enums';
import {
  type AccountContact,
  AdministrationService,
  type Approver,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.service';
import {
  LeaveDayPart,
  type LeavePeriod,
  countHalfDays,
  getDayPart,
  isValidPeriod,
} from './helpers/leave-days';
import { type LeaveTypeInfo, LeaveTypeService, toLeaveTypeInfo } from './leave-type.service';
import {
  EmployeesService,
  type LeaveProfile,
  getRequestSearch,
} from '@api/modules/employees/employees.service';
import {
  ATTACHMENT_CONTENT_TYPES,
  ATTACHMENT_MAX_BYTES,
  type AttachmentDownloadLinkDto,
  type AttachmentUploadDto,
  type AttachmentContentType,
  type CreateAttachmentUploadDto,
  type SaveAttachmentDto,
  type CreateLeaveRequestDto,
  EntitlementStatus,
  type LeaveDayCountDto,
  type LeaveDayListDto,
  type LeavePeriodDto,
  type LeaveRequestDto,
  type LeaveRequestHistoryItemDto,
  type LeaveRequestSortField,
  type ListLeaveRequestsQueryDto,
  type RejectLeaveRequestDto,
} from './dto/leave.dto';
import { EntitlementService } from './entitlement.service';
import { LeaveErrorCode } from './leave.errors';

const WITH_DETAILS = {
  employee: { select: { code: true, fullName: true } },
  leaveType: true,
} as const satisfies Prisma.LeaveRequestInclude;
type RequestWithDetails = Prisma.LeaveRequestGetPayload<{ include: typeof WITH_DETAILS }>;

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

const OPEN_STATUSES = [LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED];

// Serializes one employee's requests, so two cannot both pass the balance and overlap checks.
const LEAVE_LOCK_KEY = 5_010_002;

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

function getYear(day: string): number {
  return Number(day.slice(0, 4));
}

function toPeriod(request: {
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

function getExpiry(): string {
  return new Date(Date.now() + LINK_VALID_SECONDS * 1000).toISOString();
}

function isAllowedContentType(value: string): value is AttachmentContentType {
  return Object.hasOwn(ATTACHMENT_CONTENT_TYPES, value);
}

function isOfContentType(fileName: string, contentType: AttachmentContentType): boolean {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return ATTACHMENT_CONTENT_TYPES[contentType].some((allowed) => allowed === extension);
}

function getAttachmentFolder(requestId: string): string {
  return `leave-requests/${requestId}/`;
}

function getAttachmentKey(requestId: string): string {
  return `${getAttachmentFolder(requestId)}attachment`;
}

function hasOverlap(a: LeavePeriod, b: LeavePeriod): boolean {
  const from = a.startDate > b.startDate ? a.startDate : b.startDate;
  const to = a.endDate < b.endDate ? a.endDate : b.endDate;
  if (from > to) {
    return false;
  }
  return listDays(from, to).some((date) => {
    const partA = getDayPart(a, date);
    const partB = getDayPart(b, date);
    return (
      partA !== null &&
      partB !== null &&
      (partA === LeaveDayPart.FULL_DAY || partB === LeaveDayPart.FULL_DAY || partA === partB)
    );
  });
}

@Injectable()
export class LeaveRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
    private readonly leaveTypes: LeaveTypeService,
    private readonly employees: EmployeesService,
    private readonly entitlements: EntitlementService,
    private readonly files: FileService,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
  ) {}

  async countDays(input: LeavePeriodDto, user: CurrentUser): Promise<LeaveDayCountDto> {
    const profile = await this.requireOwnProfile(user);
    const type = await this.findType(input.leaveTypeId);
    const period: LeavePeriod = input;
    this.refuseInvalidPeriod(period);
    const halfDays = countHalfDays(
      period,
      await this.entitlements.getWorkingDates(period.startDate, period.endDate),
    );
    if (!type.isAnnual || getYear(period.startDate) !== getYear(period.endDate)) {
      return { days: formatHalfDays(halfDays), availableAfterDays: null };
    }
    const balance = await this.entitlements.getBalance(
      this.prisma,
      profile,
      getYear(period.startDate),
      null,
    );
    return {
      days: formatHalfDays(halfDays),
      availableAfterDays:
        balance.status === EntitlementStatus.CALCULATED
          ? formatHalfDays(balance.available - halfDays)
          : null,
    };
  }

  async submit(input: CreateLeaveRequestDto, user: CurrentUser): Promise<LeaveRequestDto> {
    const profile = await this.requireOwnProfile(user);
    const type = await this.findType(input.leaveTypeId);
    const period: LeavePeriod = input;
    const today = getToday();
    this.refuseInvalidRequest(profile, type, period, today);
    const workingDates = await this.entitlements.getWorkingDates(period.startDate, period.endDate);
    if (!workingDates.has(period.startDate) || !workingDates.has(period.endDate)) {
      throw new BusinessException(
        LeaveErrorCode.NOT_WORKING_DAY,
        'A request starts and ends on a working day',
      );
    }
    const halfDays = countHalfDays(period, workingDates);
    if (type.maxHalfDaysPerRequest !== null && halfDays > type.maxHalfDaysPerRequest) {
      throw new BusinessException(
        LeaveErrorCode.MAX_DAYS_EXCEEDED,
        'The request is longer than its type allows',
      );
    }
    const approver = await this.administration.getApprover(user);
    const created = await this.prisma.$transaction(async (client) => {
      await client.$executeRaw`SELECT pg_advisory_xact_lock(${LEAVE_LOCK_KEY}::int, hashtext(${profile.id}))`;
      await this.refuseOverlap(client, profile.id, period, null);
      if (type.isAnnual) {
        const balance = await this.entitlements.getBalance(
          client,
          profile,
          getYear(period.startDate),
          approver.accountId,
        );
        if (balance.status === EntitlementStatus.NOT_CALCULATED) {
          throw new BusinessException(
            LeaveErrorCode.ENTITLEMENT_NOT_CALCULATED,
            'The profile has no gender or official start date, so annual leave is not calculated',
          );
        }
        if (halfDays > balance.available) {
          throw new BusinessException(
            LeaveErrorCode.BALANCE_INSUFFICIENT,
            'The request is larger than the available annual leave',
          );
        }
      }
      const request = await client.leaveRequest.create({
        data: {
          employeeId: profile.id,
          leaveTypeId: type.id,
          startDate: parseDay(period.startDate),
          startHalf: period.startHalf,
          endDate: parseDay(period.endDate),
          endHalf: period.endHalf,
          reason: input.reason,
        },
        include: WITH_DETAILS,
      });
      await this.auditLog.record(client, {
        actorAccountId: approver.accountId,
        action: AuditAction.CREATE,
        entityType: AuditEntityType.LEAVE_REQUEST,
        entityId: request.id,
        employeeId: profile.id,
        changes: [
          { field: 'status', old: null, new: request.status },
          { field: 'leaveTypeId', old: null, new: type.id },
          { field: 'startDate', old: null, new: period.startDate },
          { field: 'startHalf', old: null, new: period.startHalf },
          { field: 'endDate', old: null, new: period.endDate },
          { field: 'endHalf', old: null, new: period.endHalf },
          { field: 'reason', old: null, new: request.reason },
        ],
      });
      return request;
    });
    await this.notifyApprovers(created, halfDays);
    return (await this.toDtos([created], { approver, own: true, today }))[0];
  }

  async listOwn(
    query: ListLeaveRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<LeaveRequestDto>> {
    const profile = await this.requireOwnProfile(user);
    const viewer = {
      approver: await this.administration.getApprover(user),
      own: true,
      today: getToday(),
    };
    return this.list(
      { ...this.getFilter(query), employeeId: profile.id, ...(await this.getSearch(query, true)) },
      query,
      viewer,
    );
  }

  async cancelOwn(id: string, user: CurrentUser): Promise<LeaveRequestDto> {
    const profile = await this.requireOwnProfile(user);
    const request = await this.find(id);
    if (request.employeeId !== profile.id) {
      throw new NotFoundException('No such request');
    }
    const today = getToday();
    if (!this.canCancelOwn(request, today)) {
      throw new BusinessException(
        LeaveErrorCode.NOT_CANCELLABLE,
        'Only a pending request, or an approved one before its start date, can be cancelled',
      );
    }
    const approver = await this.administration.getApprover(user);
    const cancelled = await this.close(
      request,
      {
        status: LeaveRequestStatus.CANCELLED,
        cancelledByAccountId: approver.accountId,
        cancelledAt: new Date(),
        cancelCause: LeaveCancelCause.EMPLOYEE,
      },
      approver.accountId,
      [request.status],
    );
    return (await this.toDtos([cancelled], { approver, own: true, today }))[0];
  }

  async listAll(
    query: ListLeaveRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<LeaveRequestDto>> {
    const viewer = {
      approver: await this.administration.getApprover(user),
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

  async approve(id: string, user: CurrentUser): Promise<LeaveRequestDto> {
    const approver = await this.administration.getApprover(user);
    const request = await this.findPendingToDecide(id, approver);
    const selfApproved = isSelfApproval(approver, request.employeeId);
    const approved = await this.close(
      request,
      {
        status: LeaveRequestStatus.APPROVED,
        decidedByAccountId: approver.accountId,
        decidedAt: new Date(),
        selfApproved,
      },
      approver.accountId,
      [LeaveRequestStatus.PENDING],
      [{ field: 'selfApproved', old: false, new: selfApproved }],
    );
    const dto = (await this.toDtos([approved], { approver, own: false, today: getToday() }))[0];
    if (!selfApproved) {
      await this.notifyRequester(approved, dto.days, null);
    }
    return dto;
  }

  async reject(
    id: string,
    input: RejectLeaveRequestDto,
    user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    const approver = await this.administration.getApprover(user);
    const request = await this.findPendingToDecide(id, approver);
    const rejected = await this.close(
      request,
      {
        status: LeaveRequestStatus.REJECTED,
        rejectionReason: input.reason,
        decidedByAccountId: approver.accountId,
        decidedAt: new Date(),
      },
      approver.accountId,
      [LeaveRequestStatus.PENDING],
      [{ field: 'rejectionReason', old: null, new: input.reason }],
    );
    const dto = (await this.toDtos([rejected], { approver, own: false, today: getToday() }))[0];
    if (!isSelfApproval(approver, request.employeeId)) {
      await this.notifyRequester(rejected, dto.days, input.reason);
    }
    return dto;
  }

  async cancelByHr(id: string, user: CurrentUser): Promise<LeaveRequestDto> {
    const approver = await this.administration.getApprover(user);
    const request = await this.find(id);
    this.refuseOwnRequest(approver, request.employeeId);
    if (request.status !== LeaveRequestStatus.APPROVED) {
      throw new BusinessException(
        LeaveErrorCode.NOT_CANCELLABLE,
        'HR cancels an approved request; a pending one is rejected',
      );
    }
    const cancelled = await this.close(
      request,
      {
        status: LeaveRequestStatus.CANCELLED,
        cancelledByAccountId: approver.accountId,
        cancelledAt: new Date(),
        cancelCause: LeaveCancelCause.HR,
      },
      approver.accountId,
      [LeaveRequestStatus.APPROVED],
    );
    return (await this.toDtos([cancelled], { approver, own: false, today: getToday() }))[0];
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

  async createAttachmentUpload(
    id: string,
    input: CreateAttachmentUploadDto,
    user: CurrentUser,
  ): Promise<AttachmentUploadDto> {
    await this.findOwnForAttachment(id, user);
    if (!isOfContentType(input.fileName, input.contentType)) {
      throw new BusinessException(
        LeaveErrorCode.ATTACHMENT_INVALID,
        'The file name does not fit the content type',
      );
    }
    const uploadKey = `uploads/${randomUUID()}`;
    const form = await this.files.createUploadForm(
      uploadKey,
      input.contentType,
      ATTACHMENT_MAX_BYTES,
    );
    return { uploadKey, url: form.url, fields: { ...form.fields }, expiresAt: getExpiry() };
  }

  async attach(id: string, input: SaveAttachmentDto, user: CurrentUser): Promise<LeaveRequestDto> {
    const request = await this.findOwnForAttachment(id, user);
    const file = await this.files.findFile(input.uploadKey);
    if (file === null) {
      throw new BusinessException(
        LeaveErrorCode.ATTACHMENT_INVALID,
        'No file was uploaded with this key',
      );
    }
    if (
      file.sizeBytes < 1 ||
      file.sizeBytes > ATTACHMENT_MAX_BYTES ||
      !isAllowedContentType(file.contentType) ||
      !isOfContentType(input.fileName, file.contentType)
    ) {
      await this.files.deleteFile(input.uploadKey);
      throw new BusinessException(
        LeaveErrorCode.ATTACHMENT_INVALID,
        'The file is too large or of a type that is not allowed',
      );
    }
    const approver = await this.administration.getApprover(user);
    await this.prisma.$transaction(async (client) => {
      await client.$executeRaw`SELECT pg_advisory_xact_lock(${LEAVE_LOCK_KEY}::int, hashtext(${request.employeeId}))`;
      const before = await client.leaveRequest.findUniqueOrThrow({
        where: { id: request.id },
        select: { attachmentFileName: true },
      });
      await client.leaveRequest.update({
        where: { id: request.id },
        data: {
          attachmentFileName: input.fileName,
          attachmentContentType: file.contentType,
          attachmentSizeBytes: file.sizeBytes,
          attachmentUploadedAt: new Date(),
        },
      });
      await this.auditLog.record(client, {
        actorAccountId: approver.accountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.LEAVE_REQUEST,
        entityId: request.id,
        employeeId: request.employeeId,
        changes: [
          { field: 'attachmentFileName', old: before.attachmentFileName, new: input.fileName },
        ],
      });
      // Last, so a failed write above keeps the file that was there; a failed move undoes it.
      await this.files.moveFile(input.uploadKey, getAttachmentKey(request.id));
    });
    const today = getToday();
    return (await this.toDtos([await this.find(request.id)], { approver, own: true, today }))[0];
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

  async cancelAllAfterResignation(): Promise<number> {
    const lastDays = new Map(
      (await this.employees.listLeaveProfiles(EmployeeStatus.RESIGNED)).flatMap((profile) =>
        profile.lastWorkingDay === null ? [] : [[profile.id, profile.lastWorkingDay] as const],
      ),
    );
    if (lastDays.size === 0) {
      return 0;
    }
    const open = await this.prisma.leaveRequest.findMany({
      where: { employeeId: { in: [...lastDays.keys()] }, status: { in: OPEN_STATUSES } },
      include: WITH_DETAILS,
    });
    const late = open.filter(
      (request) => formatDay(request.startDate) > (lastDays.get(request.employeeId) ?? ''),
    );
    await this.cancelForResignation(late, null);
    return late.length;
  }

  private async cancelForResignation(
    requests: readonly RequestWithDetails[],
    actorAccountId: string | null,
  ): Promise<void> {
    for (const request of requests) {
      await this.close(
        request,
        {
          status: LeaveRequestStatus.CANCELLED,
          cancelledByAccountId: null,
          cancelledAt: new Date(),
          cancelCause: LeaveCancelCause.RESIGNATION,
        },
        actorAccountId,
        OPEN_STATUSES,
      );
    }
  }

  async deleteAttachmentFilesOf(employeeIds: readonly string[]): Promise<void> {
    const requests = await this.prisma.leaveRequest.findMany({
      where: { employeeId: { in: [...employeeIds] }, attachmentFileName: { not: null } },
      select: { id: true },
    });
    for (const { id } of requests) {
      await this.files.deleteFolder(getAttachmentFolder(id));
    }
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
    const { people, inReason } = getRequestSearch(query, own);
    const [employeeIds, ids] = await Promise.all([
      this.employees.findIdsByPerson(query.q, people),
      inReason ? findIdsByText(this.prisma, 'leave_requests', ['reason'], query.q) : [],
    ]);
    return { OR: [{ employeeId: { in: employeeIds } }, { id: { in: ids } }] };
  }

  private async toDtos(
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
    const workingDates = await this.entitlements.getWorkingDates(from, to);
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
    const owners = await this.administration.findAccountOwners(accountIds);
    const employeeIds = [...owners.values()].flatMap(({ employeeId }) => employeeId ?? []);
    const employeeNames = await this.employees.findNames(employeeIds);
    return new Map(
      [...owners].map(([accountId, owner]) => [
        accountId,
        (owner.employeeId === null ? undefined : employeeNames.get(owner.employeeId)) ??
          owner.email,
      ]),
    );
  }

  private canCancelOwn(request: RequestWithDetails, today: string): boolean {
    return (
      request.status === LeaveRequestStatus.PENDING ||
      (request.status === LeaveRequestStatus.APPROVED && today < formatDay(request.startDate))
    );
  }

  private refuseInvalidRequest(
    profile: LeaveProfile,
    type: LeaveTypeInfo,
    period: LeavePeriod,
    today: string,
  ): void {
    if (!type.active) {
      throw new BusinessException(LeaveErrorCode.TYPE_INACTIVE, 'The leave type is deactivated');
    }
    this.refuseInvalidPeriod(period);
    if (period.startDate < today) {
      throw new BusinessException(
        LeaveErrorCode.SUBMITTED_TOO_LATE,
        'A request is sent on its start date at the latest',
      );
    }
    if (period.startDate < profile.startDate || profile.status !== EmployeeStatus.ACTIVE) {
      throw new BusinessException(LeaveErrorCode.NOT_EMPLOYED, 'The request is outside employment');
    }
    if (!type.isAnnual) {
      return;
    }
    if (profile.contractType === ContractType.PROBATION) {
      throw new BusinessException(
        LeaveErrorCode.PROBATION_ANNUAL,
        'Annual leave cannot be used on probation',
      );
    }
    if (getYear(period.startDate) !== getYear(period.endDate)) {
      throw new BusinessException(
        LeaveErrorCode.CROSSES_YEAR,
        'An annual leave request stays within one calendar year',
      );
    }
    if (getYear(period.startDate) > getYear(today) + 1) {
      throw new BusinessException(
        LeaveErrorCode.YEAR_NOT_OPEN,
        'Annual leave can be requested for this year and the next',
      );
    }
  }

  private refuseInvalidPeriod(period: LeavePeriod): void {
    if (!isValidPeriod(period)) {
      throw new BusinessException(
        LeaveErrorCode.INVALID_PERIOD,
        'The end is before the start, or a one-day request runs from afternoon to morning',
      );
    }
  }

  private async refuseOverlap(
    client: DatabaseClient,
    employeeId: string,
    period: LeavePeriod,
    exceptId: string | null,
  ): Promise<void> {
    const others = await client.leaveRequest.findMany({
      where: {
        employeeId,
        status: { in: OPEN_STATUSES },
        startDate: { lte: parseDay(period.endDate) },
        endDate: { gte: parseDay(period.startDate) },
        ...(exceptId === null ? {} : { id: { not: exceptId } }),
      },
    });
    if (others.some((other) => hasOverlap(period, toPeriod(other)))) {
      throw new BusinessException(
        LeaveErrorCode.OVERLAP,
        'The request shares a half day with another pending or approved request',
      );
    }
  }

  private refuseOwnRequest(approver: Approver, employeeId: string): void {
    if (!canApprove(approver, employeeId)) {
      throw new BusinessException(
        LeaveErrorCode.OWN_REQUEST,
        'Another active HR user decides on your leave',
      );
    }
  }

  private async findPendingToDecide(id: string, approver: Approver): Promise<RequestWithDetails> {
    const request = await this.find(id);
    if (request.status !== LeaveRequestStatus.PENDING) {
      throw new BusinessException(LeaveErrorCode.NOT_PENDING, 'The request is no longer pending');
    }
    this.refuseOwnRequest(approver, request.employeeId);
    return request;
  }

  private async findOwnForAttachment(id: string, user: CurrentUser): Promise<RequestWithDetails> {
    const profile = await this.requireOwnProfile(user);
    const request = await this.find(id);
    if (request.employeeId !== profile.id) {
      throw new NotFoundException('No such request');
    }
    if (!request.leaveType.attachmentsAllowed) {
      throw new BusinessException(
        LeaveErrorCode.ATTACHMENTS_NOT_ALLOWED,
        'The leave type does not accept attachments',
      );
    }
    const open = OPEN_STATUSES.some((status) => status === request.status);
    if (!open || getToday() > formatDay(request.endDate)) {
      throw new BusinessException(
        LeaveErrorCode.REQUEST_ENDED,
        'Attachments are added until the last day of an open request',
      );
    }
    return request;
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

  private async close(
    request: RequestWithDetails,
    data: Prisma.LeaveRequestUncheckedUpdateManyInput,
    actorAccountId: string | null,
    fromStatuses: readonly LeaveRequestStatus[],
    extra: readonly AuditChange[] = [],
  ): Promise<RequestWithDetails> {
    return this.prisma.$transaction(async (client) => {
      const result = await client.leaveRequest.updateMany({
        where: { id: request.id, status: { in: [...fromStatuses] } },
        data,
      });
      if (result.count === 0) {
        throw new BusinessException(LeaveErrorCode.NOT_PENDING, 'The request has changed');
      }
      const after = await client.leaveRequest.findUniqueOrThrow({
        where: { id: request.id },
        include: WITH_DETAILS,
      });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.LEAVE_REQUEST,
        entityId: request.id,
        employeeId: request.employeeId,
        changes: [
          { field: 'status', old: request.status, new: after.status },
          ...(after.cancelCause === null
            ? []
            : [{ field: 'cancelCause', old: null, new: after.cancelCause }]),
          ...extra,
        ],
      });
      return after;
    });
  }

  private async find(id: string): Promise<RequestWithDetails> {
    const request = await this.prisma.leaveRequest.findUnique({
      where: { id },
      include: WITH_DETAILS,
    });
    if (request === null) {
      throw new NotFoundException('No such request');
    }
    return request;
  }

  private async findType(id: string): Promise<LeaveTypeInfo> {
    const type = await this.leaveTypes.findTypeInfo(id);
    if (type === null) {
      throw new NotFoundException('No such leave type');
    }
    return type;
  }

  private async requireOwnProfile(user: CurrentUser): Promise<LeaveProfile> {
    const employeeId =
      user.role === Role.ADMIN ? null : await this.administration.getEmployeeIdOf(user);
    const profile = employeeId === null ? null : await this.employees.findLeaveProfile(employeeId);
    if (profile === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return profile;
  }

  private async notifyApprovers(request: RequestWithDetails, halfDays: number): Promise<void> {
    const approvers = await this.administration.listApproverContacts(request.employeeId);
    for (const approver of approvers) {
      await this.sendSafely(approver, 'leave_request.submitted_mail_failed', () =>
        this.mail.sendLeaveSubmitted({
          to: approver.email,
          language: approver.language,
          employeeName: request.employee.fullName,
          employeeCode: request.employee.code,
          leaveTypeName: request.leaveType.name,
          startDate: formatDay(request.startDate),
          endDate: formatDay(request.endDate),
          days: formatHalfDays(halfDays),
          reason: request.reason,
        }),
      );
    }
  }

  private async notifyRequester(
    request: RequestWithDetails,
    days: string,
    rejectionReason: string | null,
  ): Promise<void> {
    const requester = await this.administration.findContactOfEmployee(request.employeeId);
    if (requester === null) {
      return;
    }
    await this.sendSafely(requester, 'leave_request.decided_mail_failed', () =>
      this.mail.sendLeaveDecided({
        to: requester.email,
        language: requester.language,
        leaveTypeName: request.leaveType.name,
        startDate: formatDay(request.startDate),
        endDate: formatDay(request.endDate),
        days,
        rejectionReason,
      }),
    );
  }

  private async sendSafely(
    recipient: AccountContact,
    event: string,
    send: () => Promise<void>,
  ): Promise<void> {
    try {
      await send();
    } catch (error) {
      this.logger.writeLogEntry('error', {
        module: 'leave',
        event,
        message: 'A leave request email could not be sent',
        fields: { accountId: recipient.accountId },
        error,
      });
    }
  }
}
