import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { type Approver, isSelfApproval } from '@api/common/auth/approver';
import { getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, getToday, listDays, parseDay } from '@api/common/datetime/date';
import { FileService } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import type { LeaveRequest, Prisma } from '@api/generated/prisma/client';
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
  AdministrationQueries,
} from '@api/modules/administration/administration.queries';
import { countHalfDays, getFirstRequestDay } from './helpers/leave-days';
import {
  LeaveDayPart,
  type LeavePeriod,
  getDayPart,
  toPeriod,
} from '@api/common/datetime/leave-period';
import { type LeaveTypeInfo } from './leave-type.queries';
import { type LeaveProfile, LeaveProfileQueries } from './leave-profile.queries';
import {
  ATTACHMENT_CONTENT_TYPES,
  ATTACHMENT_MAX_BYTES,
  type AttachmentUploadDto,
  type AttachmentContentType,
  type CreateAttachmentUploadDto,
  type SaveAttachmentDto,
  type CreateLeaveRequestDto,
  EntitlementStatus,
  type LeaveRequestDto,
  type RejectLeaveRequestDto,
} from './dto/leave.dto';
import { refuseUndecidable } from './helpers/leader-rules';
import { LeaveErrorCode } from './leave.errors';
import {
  LeaveRequestQueries,
  RequestWithDetails,
  OPEN_STATUSES,
  getYear,
  getExpiry,
  getAttachmentFolder,
  getAttachmentKey,
  isOpenForAttachment,
} from './leave-request.queries';
import { EntitlementQueries } from './entitlement.queries';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';

function isAllowedContentType(value: string): value is AttachmentContentType {
  return Object.hasOwn(ATTACHMENT_CONTENT_TYPES, value);
}

function isOfContentType(fileName: string, contentType: AttachmentContentType): boolean {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return ATTACHMENT_CONTENT_TYPES[contentType].some((allowed) => allowed === extension);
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
    private readonly files: FileService,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
    private readonly administrationQueries: AdministrationQueries,
    private readonly leaveProfileQueries: LeaveProfileQueries,
    private readonly leaveRequestQueries: LeaveRequestQueries,
    private readonly entitlementQueries: EntitlementQueries,
  ) {}

  async submit(input: CreateLeaveRequestDto, user: CurrentUser): Promise<LeaveRequestDto> {
    const profile = await this.leaveRequestQueries.requireOwnProfile(user);
    const type = await this.leaveRequestQueries.findType(input.leaveTypeId);
    const period: LeavePeriod = input;
    const today = getToday();
    this.refuseInvalidRequest(profile, type, period, today);
    const reason = input.reason ?? '';
    if (type.reasonRequired && reason === '') {
      throw new BusinessException(
        LeaveErrorCode.REASON_REQUIRED,
        'A request of this leave type needs a reason',
      );
    }
    const workingDates = await this.entitlementQueries.getWorkingDates(
      period.startDate,
      period.endDate,
    );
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
    const approver = await getApprover(this.prisma, user);
    // A past day waits for HR, so a request sent afterwards does not remove an absence by itself.
    const autoApproved = type.isAnnual && period.startDate >= today;
    const saved = await this.prisma.transaction(async () => {
      // One leave change per employee at a time, so two cannot both pass the balance check.
      await takeLock(this.prisma, LockArea.LEAVE, profile.id);
      await this.refuseOverlap(profile.id, period, null);
      if (type.isAnnual) {
        const balance = await this.entitlementQueries.getBalance(
          profile,
          getYear(period.startDate),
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
      const request = await this.prisma.leaveRequest.create({
        data: {
          employeeId: profile.id,
          leaveTypeId: type.id,
          startDate: parseDay(period.startDate),
          startHalf: period.startHalf,
          endDate: parseDay(period.endDate),
          endHalf: period.endHalf,
          reason,
          ...(autoApproved ? { status: LeaveRequestStatus.APPROVED, decidedAt: new Date() } : {}),
        },
      });
      const thisYear = getYear(today);
      if (type.isAnnual && getYear(period.startDate) < thisYear) {
        // Days left last year were carried over, so they can be used already this year.
        const balance = await this.entitlementQueries.getBalance(profile, thisYear);
        if (balance.available < 0) {
          throw new BusinessException(
            LeaveErrorCode.BALANCE_INSUFFICIENT,
            'The days of last year were carried over and are used',
          );
        }
      }
      await this.auditLog.record({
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
          ...(autoApproved ? [{ field: 'autoApproved', old: null, new: true }] : []),
        ],
      });
      return request;
    });
    const created = await this.leaveRequestQueries.find(saved.id);
    return (await this.leaveRequestQueries.toDtos([created], { approver, own: true, today }))[0];
  }

  async cancelOwn(id: string, user: CurrentUser): Promise<LeaveRequestDto> {
    const profile = await this.leaveRequestQueries.requireOwnProfile(user);
    const request = await this.leaveRequestQueries.find(id);
    if (request.employeeId !== profile.id) {
      throw new NotFoundException('No such request');
    }
    const today = getToday();
    if (!this.leaveRequestQueries.canCancelOwn(request, today)) {
      throw new BusinessException(
        LeaveErrorCode.NOT_CANCELLABLE,
        'Only a pending request, or an approved one before its start date, can be cancelled',
      );
    }
    const approver = await getApprover(this.prisma, user);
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
    return (await this.leaveRequestQueries.toDtos([cancelled], { approver, own: true, today }))[0];
  }

  async approve(id: string, user: CurrentUser): Promise<LeaveRequestDto> {
    const approver = await getApprover(this.prisma, user);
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
    const dto = (
      await this.leaveRequestQueries.toDtos([approved], { approver, own: false, today: getToday() })
    )[0];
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
    const approver = await getApprover(this.prisma, user);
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
    const dto = (
      await this.leaveRequestQueries.toDtos([rejected], { approver, own: false, today: getToday() })
    )[0];
    if (!isSelfApproval(approver, request.employeeId)) {
      await this.notifyRequester(rejected, dto.days, input.reason);
    }
    return dto;
  }

  async cancelByHr(id: string, user: CurrentUser): Promise<LeaveRequestDto> {
    const approver = await getApprover(this.prisma, user);
    const request = await this.leaveRequestQueries.find(id);
    refuseUndecidable(approver, request.employeeId);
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
    return (
      await this.leaveRequestQueries.toDtos([cancelled], {
        approver,
        own: false,
        today: getToday(),
      })
    )[0];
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
    const approver = await getApprover(this.prisma, user);
    await this.prisma.transaction(async () => {
      await takeLock(this.prisma, LockArea.LEAVE, request.employeeId);
      const before = await this.prisma.leaveRequest.findUniqueOrThrow({
        where: { id: request.id },
        select: { attachmentFileName: true },
      });
      await this.prisma.leaveRequest.update({
        where: { id: request.id },
        data: {
          attachmentFileName: input.fileName,
          attachmentContentType: file.contentType,
          attachmentSizeBytes: file.sizeBytes,
          attachmentUploadedAt: new Date(),
        },
      });
      await this.auditLog.record({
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
    return (
      await this.leaveRequestQueries.toDtos([await this.leaveRequestQueries.find(request.id)], {
        approver,
        own: true,
        today,
      })
    )[0];
  }

  async cancelAllAfterResignation(): Promise<number> {
    const lastDays = new Map(
      (await this.leaveProfileQueries.list(EmployeeStatus.RESIGNED)).flatMap((profile) =>
        profile.lastWorkingDay === null ? [] : [[profile.id, profile.lastWorkingDay] as const],
      ),
    );
    if (lastDays.size === 0) {
      return 0;
    }
    const open = await this.prisma.leaveRequest.findMany({
      where: { employeeId: { in: [...lastDays.keys()] }, status: { in: OPEN_STATUSES } },
    });
    const late = open.filter(
      (request) => formatDay(request.startDate) > (lastDays.get(request.employeeId) ?? ''),
    );
    await this.cancelForResignation(late, null);
    return late.length;
  }

  private async cancelForResignation(
    requests: readonly LeaveRequest[],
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

  private refuseInvalidRequest(
    profile: LeaveProfile,
    type: LeaveTypeInfo,
    period: LeavePeriod,
    today: string,
  ): void {
    if (!type.active) {
      throw new BusinessException(LeaveErrorCode.TYPE_INACTIVE, 'The leave type is deactivated');
    }
    this.leaveRequestQueries.refuseInvalidPeriod(period);
    if (period.startDate < getFirstRequestDay(today)) {
      throw new BusinessException(
        LeaveErrorCode.SUBMITTED_TOO_LATE,
        'A request starts on the first day of last month at the earliest',
      );
    }
    if (period.startDate < profile.startDate || profile.status !== EmployeeStatus.ACTIVE) {
      throw new BusinessException(LeaveErrorCode.NOT_EMPLOYED, 'The request is outside employment');
    }
    if (!type.isAnnual) {
      return;
    }
    if (profile.contractType === null) {
      throw new BusinessException(
        LeaveErrorCode.NO_CONTRACT,
        'Annual leave cannot be used without a contract',
      );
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

  private async refuseOverlap(
    employeeId: string,
    period: LeavePeriod,
    exceptId: string | null,
  ): Promise<void> {
    const others = await this.prisma.leaveRequest.findMany({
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

  private async findPendingToDecide(id: string, approver: Approver): Promise<RequestWithDetails> {
    const request = await this.leaveRequestQueries.find(id);
    if (request.status !== LeaveRequestStatus.PENDING) {
      throw new BusinessException(LeaveErrorCode.NOT_PENDING, 'The request is no longer pending');
    }
    refuseUndecidable(approver, request.employeeId);
    return request;
  }

  private async findOwnForAttachment(id: string, user: CurrentUser): Promise<RequestWithDetails> {
    const profile = await this.leaveRequestQueries.requireOwnProfile(user);
    const request = await this.leaveRequestQueries.find(id);
    if (request.employeeId !== profile.id) {
      throw new NotFoundException('No such request');
    }
    if (!request.leaveType.attachmentsAllowed) {
      throw new BusinessException(
        LeaveErrorCode.ATTACHMENTS_NOT_ALLOWED,
        'The leave type does not accept attachments',
      );
    }
    if (!isOpenForAttachment(request, getToday())) {
      throw new BusinessException(
        LeaveErrorCode.REQUEST_ENDED,
        'Attachments are added while the request is pending, or until its last day once approved',
      );
    }
    return request;
  }

  private async close(
    request: LeaveRequest,
    data: Prisma.LeaveRequestUncheckedUpdateManyInput,
    actorAccountId: string | null,
    fromStatuses: readonly LeaveRequestStatus[],
    extra: readonly AuditChange[] = [],
  ): Promise<RequestWithDetails> {
    await this.prisma.transaction(async () => {
      const result = await this.prisma.leaveRequest.updateMany({
        where: { id: request.id, status: { in: [...fromStatuses] } },
        data,
      });
      if (result.count === 0) {
        throw new BusinessException(LeaveErrorCode.NOT_PENDING, 'The request has changed');
      }
      const after = await this.prisma.leaveRequest.findUniqueOrThrow({ where: { id: request.id } });
      await this.auditLog.record({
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
    });
    return this.leaveRequestQueries.find(request.id);
  }

  private async notifyRequester(
    request: RequestWithDetails,
    days: string,
    rejectionReason: string | null,
  ): Promise<void> {
    const requester = await this.administrationQueries.findContactOfEmployee(request.employeeId);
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
