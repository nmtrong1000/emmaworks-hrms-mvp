import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { formatDay, getLastDayOfMonth, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortReaders, sortItems } from '@api/common/http/list-query';
import { Paged } from '@api/common/http/paged';
import type { AttendanceRecord, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import {
  AdministrationService,
  type Approver,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.service';
import { WorkingCalendarService } from '@api/modules/administration/working-calendar.service';
import { ShiftAssignmentService } from '@api/modules/employees/shift-assignment.service';
import { LeaveRequestService } from '@api/modules/leave/leave-request.service';
import { AttendanceErrorCode } from './attendance.errors';
import type {
  AttendanceDayDto,
  AttendanceMonthDto,
  CorrectAttendanceDayDto,
  DailyAttendanceItemDto,
  DailyAttendanceSortField,
  ListDailyAttendanceQueryDto,
} from './dto/attendance.dto';
import { AttendanceStatus, findShiftOn, toAttendanceDayDto } from './helpers/day-status';
import { refuseInvalidTimes, refuseOwnRequest } from './helpers/request-rules';

const SORT_READERS: SortReaders<DailyAttendanceSortField, DailyAttendanceItemDto> = {
  fullName: ({ fullName }) => fullName,
  departmentName: ({ departmentName }) => departmentName,
  shiftStartTime: ({ shiftStartTime }) => shiftStartTime,
  checkInAt: ({ checkInAt }) => checkInAt,
  checkOutAt: ({ checkOutAt }) => checkOutAt,
  status: ({ status }) => Object.values(AttendanceStatus).indexOf(status),
};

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
    private readonly administration: AdministrationService,
    private readonly calendar: WorkingCalendarService,
    private readonly shifts: ShiftAssignmentService,
    private readonly leave: LeaveRequestService,
  ) {}

  /** The first check-in of the day counts; the time is the server's. */
  async checkIn(user: CurrentUser): Promise<AttendanceDayDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
    const now = new Date();
    const today = getToday(now);
    await this.refuseOutsideEmployment(employeeId, today);
    const shift = await this.shifts.getShiftOn(employeeId, today);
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
    return this.getDay(employeeId, today);
  }

  /** The employee may check out again; the last check-out counts. */
  async checkOut(user: CurrentUser): Promise<AttendanceDayDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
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
    return this.getDay(employeeId, today);
  }

  async getOwnToday(user: CurrentUser): Promise<AttendanceDayDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
    return this.getDay(employeeId, getToday(new Date()));
  }

  async getOwnMonth(user: CurrentUser, month: string): Promise<AttendanceMonthDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
    const today = getToday(new Date());
    const history = await this.shifts.getStaffHistory(employeeId);
    const ends = [getLastDayOfMonth(month), today, history.lastWorkingDay].filter(
      (day): day is string => day !== null,
    );
    const from = [`${month}-01`, history.startDate].sort().at(-1) ?? `${month}-01`;
    const to = ends.sort()[0];
    if (to < from) {
      return { month, days: [] };
    }
    const [days, leaves, records] = await Promise.all([
      this.calendar.getDays(from, to),
      this.leave.listApprovedLeaveDays(from, to, employeeId),
      this.prisma.attendanceRecord.findMany({
        where: { employeeId, workDate: { gte: parseDay(from), lte: parseDay(to) } },
      }),
    ]);
    const recordByDay = new Map(records.map((record) => [formatDay(record.workDate), record]));
    return {
      month,
      days: days.map((day) =>
        toAttendanceDayDto(
          {
            day,
            shift: findShiftOn(history.assignments, day.date),
            record: recordByDay.get(day.date),
            leaveParts: leaves.filter(({ date }) => date === day.date).map(({ part }) => part),
          },
          today,
        ),
      ),
    };
  }

  /**
   * Statuses are worked out here, so the status filter and paging run in memory: at most 100
   * employees.
   */
  async listDay(
    query: ListDailyAttendanceQueryDto,
    user: CurrentUser,
  ): Promise<Paged<DailyAttendanceItemDto>> {
    const today = getToday(new Date());
    if (query.date > today) {
      throw new BusinessException(
        AttendanceErrorCode.DATE_IN_FUTURE,
        'The daily list shows today and earlier days',
      );
    }
    const [staff, [day], leaves, approver] = await Promise.all([
      this.shifts.listStaffOn(query.date, query),
      this.calendar.getDays(query.date, query.date),
      this.leave.listApprovedLeaveDays(query.date, query.date),
      this.administration.getApprover(user),
    ]);
    const records = await this.prisma.attendanceRecord.findMany({
      where: { workDate: parseDay(query.date), employeeId: { in: staff.map(({ id }) => id) } },
    });
    const recordByEmployee = new Map(records.map((record) => [record.employeeId, record]));
    const items = staff
      .map((member): DailyAttendanceItemDto =>
        Object.assign(
          toAttendanceDayDto(
            {
              day,
              shift: member.shift,
              record: recordByEmployee.get(member.id),
              leaveParts: leaves
                .filter(({ employeeId }) => employeeId === member.id)
                .map(({ part }) => part),
            },
            today,
          ),
          {
            employeeId: member.id,
            employeeCode: member.code,
            fullName: member.fullName,
            departmentName: member.departmentName,
            canCorrect: canApprove(approver, member.id),
          },
        ),
      )
      .filter((item) => query.status === undefined || query.status.includes(item.status));
    return Paged.slice(sortItems(items, query.sort, SORT_READERS), query);
  }

  async correctDay(
    employeeId: string,
    date: string,
    input: CorrectAttendanceDayDto,
    user: CurrentUser,
  ): Promise<AttendanceDayDto> {
    const approver = await this.administration.getApprover(user);
    refuseOwnRequest(approver, employeeId);
    const checkInAt = new Date(input.checkInAt);
    const checkOutAt = input.checkOutAt ? new Date(input.checkOutAt) : null;
    refuseInvalidTimes(date, checkInAt, checkOutAt);
    await this.refuseOutsideEmployment(employeeId, date);
    const correction = { employeeId, workDate: date, checkInAt, checkOutAt, note: input.note };
    await this.prisma.$transaction((client) => this.saveCorrection(client, correction, approver));
    return this.getDay(employeeId, date);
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
      const shift = await this.shifts.getShiftOn(correction.employeeId, correction.workDate);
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

  private async getDay(employeeId: string, date: string): Promise<AttendanceDayDto> {
    const [[day], shift, leaves, record] = await Promise.all([
      this.calendar.getDays(date, date),
      this.shifts.getShiftOn(employeeId, date),
      this.leave.listApprovedLeaveDays(date, date, employeeId),
      this.prisma.attendanceRecord.findUnique({
        where: { employeeId_workDate: { employeeId, workDate: parseDay(date) } },
      }),
    ]);
    return toAttendanceDayDto(
      { day, shift, record: record ?? undefined, leaveParts: leaves.map(({ part }) => part) },
      getToday(new Date()),
    );
  }

  async refuseOutsideEmployment(employeeId: string, day: string): Promise<void> {
    const history = await this.shifts.getStaffHistory(employeeId);
    if (
      day < history.startDate ||
      (history.lastWorkingDay !== null && day > history.lastWorkingDay)
    ) {
      throw new BusinessException(
        AttendanceErrorCode.NOT_EMPLOYED,
        'The day is outside the working period of the employee',
      );
    }
  }

  async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await this.administration.getEmployeeIdOf(user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }
}
