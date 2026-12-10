import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { PrismaService } from '@api/common/database/prisma.service';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { formatDay, getLastDayOfMonth, getToday, parseDay } from '@api/common/http/dates';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { toTimeOfDay } from '@api/common/http/time-of-day';
import { Paged } from '@api/common/http/paged';
import type { AttendanceRecord } from '@api/generated/prisma/client';
import { AdministrationService } from '@api/modules/administration/administration.service';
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
  DailyAttendanceItemDto,
  ListDailyAttendanceQueryDto,
} from './dto/attendance.dto';
import { getDayStatus } from './helpers/day-status';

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
        throw alreadyCheckedIn();
      }
      throw error;
    }
    return this.getOwnDay(employeeId, today);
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
    return this.getOwnDay(employeeId, today);
  }

  async getOwnToday(user: CurrentUser): Promise<AttendanceDayDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
    return this.getOwnDay(employeeId, getToday(new Date()));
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
  async listDay(query: ListDailyAttendanceQueryDto): Promise<Paged<DailyAttendanceItemDto>> {
    const today = getToday(new Date());
    if (query.date > today) {
      throw new BusinessException(
        AttendanceErrorCode.DATE_IN_FUTURE,
        'The daily list shows today and earlier days',
      );
    }
    const [staff, [day]] = await Promise.all([
      this.shifts.listStaffOn(query.date, { departmentId: query.departmentId, q: query.q }),
      this.calendar.getDays(query.date, query.date),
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
        }),
      )
      .filter((item) => query.status === undefined || item.status === query.status);
    const start = (query.page - 1) * query.pageSize;
    return Paged.of(items.slice(start, start + query.pageSize), items.length, query);
  }

  private async getOwnDay(employeeId: string, today: string): Promise<AttendanceDayDto> {
    const [[day], shift, record] = await Promise.all([
      this.calendar.getDays(today, today),
      this.shifts.getShiftOn(employeeId, today),
      this.prisma.attendanceRecord.findUnique({
        where: { employeeId_workDate: { employeeId, workDate: parseDay(today) } },
      }),
    ]);
    return toDayDto(day, today, shift, record ?? undefined);
  }

  private async refuseOutsideEmployment(employeeId: string, day: string): Promise<void> {
    const history = await this.shifts.getStaffHistory(employeeId);
    if (
      day < history.startDate ||
      (history.lastWorkingDay !== null && day > history.lastWorkingDay)
    ) {
      throw new BusinessException(
        AttendanceErrorCode.NOT_EMPLOYED,
        'The day is outside your working period',
      );
    }
  }

  private async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await this.administration.getEmployeeIdOf(user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }
}

function alreadyCheckedIn(): BusinessException {
  return new BusinessException(
    AttendanceErrorCode.ALREADY_CHECKED_IN,
    'You have already checked in today',
  );
}
