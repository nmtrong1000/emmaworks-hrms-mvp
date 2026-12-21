import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { AttendanceRecord, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { type Approver, isSelfApproval } from '@api/modules/administration/administration.queries';
import { AttendanceErrorCode } from './attendance.errors';
import type { AttendanceDayDto, CorrectAttendanceDayDto } from './dto/attendance.dto';
import { refuseInvalidTimes, refuseOwnRequest } from './helpers/request-rules';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { ShiftAssignmentQueries } from '@api/modules/employees/shift-assignment.queries';
import { AttendanceQueries } from './attendance.queries';

export interface Correction {
  readonly employeeId: string;
  readonly workDate: string;
  readonly checkInAt: Date;
  readonly checkOutAt: Date | null;
  readonly note: string;
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly shiftAssignmentQueries: ShiftAssignmentQueries,
    private readonly attendanceQueries: AttendanceQueries,
  ) {}

  /** The first check-in of the day counts; the time is the server's. */
  async checkIn(user: CurrentUser): Promise<AttendanceDayDto> {
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    const now = new Date();
    const today = getToday(now);
    await this.attendanceQueries.refuseOutsideEmployment(employeeId, today);
    const shift = await this.shiftAssignmentQueries.getShiftOn(employeeId, today);
    if (shift === null) {
      throw new BusinessException(AttendanceErrorCode.NO_SHIFT, 'You have no shift yet');
    }
    try {
      await this.prisma.attendanceRecord.create({
        data: {
          employeeId,
          workDate: parseDay(today),
          checkInAt: now,
          shiftStartMinute: shift.startMinute,
          shiftEndMinute: shift.endMinute,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BusinessException(
          AttendanceErrorCode.ALREADY_CHECKED_IN,
          'You have already checked in today',
        );
      }
      throw error;
    }
    return this.attendanceQueries.getDay(employeeId, today);
  }

  async markCheckoutReminderSent(recordId: string, at: Date): Promise<void> {
    await this.prisma.attendanceRecord.update({
      where: { id: recordId },
      data: { checkoutReminderSentAt: at },
    });
  }

  /** The employee may check out again; the last check-out counts. */
  async checkOut(user: CurrentUser): Promise<AttendanceDayDto> {
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    const now = new Date();
    const today = getToday(now);
    const result = await this.prisma.attendanceRecord.updateMany({
      where: { employeeId, workDate: parseDay(today) },
      data: { checkOutAt: now },
    });
    if (result.count === 0) {
      throw new BusinessException(
        AttendanceErrorCode.NOT_CHECKED_IN,
        'Check in before checking out',
      );
    }
    return this.attendanceQueries.getDay(employeeId, today);
  }

  async correctDay(
    employeeId: string,
    date: string,
    input: CorrectAttendanceDayDto,
    user: CurrentUser,
  ): Promise<AttendanceDayDto> {
    const approver = await this.administrationQueries.getApprover(user);
    refuseOwnRequest(approver, employeeId);
    const checkInAt = new Date(input.checkInAt);
    const checkOutAt = input.checkOutAt ? new Date(input.checkOutAt) : null;
    refuseInvalidTimes(date, checkInAt, checkOutAt);
    await this.attendanceQueries.refuseOutsideEmployment(employeeId, date);
    const correction = { employeeId, workDate: date, checkInAt, checkOutAt, note: input.note };
    await this.prisma.$transaction((client) => this.saveCorrection(client, correction, approver));
    return this.attendanceQueries.getDay(employeeId, date);
  }

  async saveCorrection(
    client: Prisma.TransactionClient,
    correction: Correction,
    approver: Approver,
  ): Promise<void> {
    const key = {
      employeeId_workDate: {
        employeeId: correction.employeeId,
        workDate: parseDay(correction.workDate),
      },
    };
    const current = await client.attendanceRecord.findUnique({ where: key });
    const times = { checkInAt: correction.checkInAt, checkOutAt: correction.checkOutAt };
    let saved: AttendanceRecord;
    if (current === null) {
      const shift = await this.shiftAssignmentQueries.getShiftOn(
        correction.employeeId,
        correction.workDate,
      );
      if (shift === null) {
        throw new BusinessException(
          AttendanceErrorCode.REQUEST_NO_SHIFT,
          'The employee has no shift on the work date',
        );
      }
      saved = await client.attendanceRecord.create({
        data: {
          employeeId: correction.employeeId,
          workDate: parseDay(correction.workDate),
          ...times,
          shiftStartMinute: shift.startMinute,
          shiftEndMinute: shift.endMinute,
        },
      });
    } else {
      saved = await client.attendanceRecord.update({
        where: key,
        data: { ...times, checkoutReminderSentAt: null },
      });
    }
    const changes: AuditChange[] = [
      {
        field: 'checkInAt',
        old: current?.checkInAt.toISOString() ?? null,
        new: saved.checkInAt.toISOString(),
      },
      {
        field: 'checkOutAt',
        old: current?.checkOutAt?.toISOString() ?? null,
        new: saved.checkOutAt?.toISOString() ?? null,
      },
    ].filter((change) => change.old !== change.new);
    changes.push({ field: 'note', old: null, new: correction.note });
    if (isSelfApproval(approver, correction.employeeId)) {
      changes.push({ field: 'selfApproved', old: false, new: true });
    }
    await this.auditLog.record(client, {
      actorAccountId: approver.accountId,
      action: current === null ? AuditAction.CREATE : AuditAction.UPDATE,
      entityType: AuditEntityType.ATTENDANCE_RECORD,
      entityId: saved.id,
      employeeId: correction.employeeId,
      changes,
    });
  }
}
