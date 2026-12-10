import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type AuditChange, AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { formatDay, getLastDayOfMonth, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { toTimeOfDay } from '@api/common/datetime/time';
import { Paged } from '@api/common/http/paged';
import type { AttendanceRecord, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import {
  AdministrationService,
  type Approver,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.service';
import {
  type CalendarDay,
  CalendarDayType,
  WorkingCalendarService,
} from '@api/modules/administration/working-calendar.service';
import { ShiftService, type ShiftTimes } from '@api/modules/employees/shift.service';
import { AttendanceErrorCode } from './attendance.errors';
import type {
  AttendanceDayDto,
  AttendanceMonthDto,
  CorrectAttendanceDayDto,
  DailyAttendanceItemDto,
  ListDailyAttendanceQueryDto,
} from './dto/attendance.dto';
import { getDayStatus } from './helpers/day-status';
import { refuseInvalidTimes, refuseOwnRequest } from './helpers/request-rules';

/** The check-in and check-out a correction sets on a day, with its note (BRD 5.2). */
export interface Correction {
  readonly employeeId: string;
  readonly workDate: string;
  readonly checkInAt: Date;
  readonly checkOutAt: Date | null;
  readonly note: string;
}

function toDayDto(
  day: CalendarDay,
  today: string,
  shift: ShiftTimes | null,
  record: AttendanceRecord | undefined,
): AttendanceDayDto {
  const { status, late } = getDayStatus({
    isWorkingDay: day.type === CalendarDayType.WORKING_DAY,
    isToday: day.date === today,
    record: record ?? null,
  });
  // A day with a check-in keeps the shift times it had then (Open question 5).
  const startMinute = record?.shiftStartMinute ?? shift?.startMinute;
  const endMinute = record?.shiftEndMinute ?? shift?.endMinute;
  return {
    date: day.date,
    dayType: day.type,
    dayName: day.name,
    shiftName: shift?.name ?? null,
    shiftStartTime: startMinute === undefined ? null : toTimeOfDay(startMinute),
    shiftEndTime: endMinute === undefined ? null : toTimeOfDay(endMinute),
    checkInAt: record?.checkInAt.toISOString() ?? null,
    checkOutAt: record?.checkOutAt?.toISOString() ?? null,
    status,
    late,
  };
}

/**
 * Check-in and check-out, the employee's own days and the daily list for HR (BRD 4.2, 5.2). Part
 * of HLD C3 "Attendance": it reads working days from Administration and employees with their
 * shifts from Employees.
 */
@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
    private readonly calendar: WorkingCalendarService,
    private readonly shifts: ShiftService,
  ) {}

  /** The first check-in of the day counts; the time is the server's (Decisions). */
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

  /** The employee may check out again; the last check-out counts (Open question 7). */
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

  /** The days of the month from the start date to today, or to the last working day. */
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
    const [days, records] = await Promise.all([
      this.calendar.getDays(from, to),
      this.prisma.attendanceRecord.findMany({
        where: { employeeId, workDate: { gte: parseDay(from), lte: parseDay(to) } },
      }),
    ]);
    const recordByDay = new Map(records.map((record) => [formatDay(record.workDate), record]));
    // Newest first, so the first one on or before a day is that day's shift.
    const assignments = [...history.assignments].reverse();
    return {
      month,
      days: days.map((day) =>
        toDayDto(
          day,
          today,
          assignments.find((assignment) => assignment.effectiveFrom <= day.date)?.shift ?? null,
          recordByDay.get(day.date),
        ),
      ),
    };
  }

  /**
   * Every employee who works on the day, with their status (BRD 4.2). Statuses are worked out
   * here, so the status filter and paging run in memory: at most 100 employees (NFR-01).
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
    const [staff, [day], approver] = await Promise.all([
      this.shifts.listStaffOn(query.date, { departmentId: query.departmentId, q: query.q }),
      this.calendar.getDays(query.date, query.date),
      this.administration.getApprover(user),
    ]);
    const records = await this.prisma.attendanceRecord.findMany({
      where: { workDate: parseDay(query.date), employeeId: { in: staff.map(({ id }) => id) } },
    });
    const recordByEmployee = new Map(records.map((record) => [record.employeeId, record]));
    const items = staff
      .map((member): DailyAttendanceItemDto =>
        Object.assign(toDayDto(day, today, member.shift, recordByEmployee.get(member.id)), {
          employeeId: member.id,
          employeeCode: member.code,
          fullName: member.fullName,
          departmentName: member.departmentName,
          canCorrect: canApprove(approver, member.id),
        }),
      )
      .filter((item) => query.status === undefined || item.status === query.status);
    const start = (query.page - 1) * query.pageSize;
    return Paged.of(items.slice(start, start + query.pageSize), items.length, query);
  }

  /**
   * HR sets the check-in and check-out of a day with a note, creating the day when there was no
   * check-in (BRD 4.2, 5.2); their own day only as the only active HR user (BRD 3).
   */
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

  /**
   * Sets the times of a day, creating it with the shift of the day if there was no check-in, and
   * keeps the old and new times, who changed them and the note in the audit log (BRD 5.2).
   */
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
    const [[day], shift, record] = await Promise.all([
      this.calendar.getDays(date, date),
      this.shifts.getShiftOn(employeeId, date),
      this.prisma.attendanceRecord.findUnique({
        where: { employeeId_workDate: { employeeId, workDate: parseDay(date) } },
      }),
    ]);
    return toDayDto(day, getToday(new Date()), shift, record ?? undefined);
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
