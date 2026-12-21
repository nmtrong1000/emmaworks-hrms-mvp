import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, getLastDayOfMonth, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortReaders, sortItems } from '@api/common/http/list-query';
import { Paged } from '@api/common/http/paged';
import { canApprove } from '@api/modules/administration/administration.queries';
import { AttendanceErrorCode } from './attendance.errors';
import type {
  AttendanceDayDto,
  AttendanceMonthDto,
  DailyAttendanceItemDto,
  DailyAttendanceSortField,
  ListDailyAttendanceQueryDto,
} from './dto/attendance.dto';
import { AttendanceStatus, findShiftOn, toAttendanceDayDto } from './helpers/day-status';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { WorkingCalendarQueries } from '@api/modules/administration/working-calendar.queries';
import { ShiftAssignmentQueries } from '@api/modules/employees/shift-assignment.queries';
import { LeaveRequestQueries } from '@api/modules/leave/leave-request.queries';

const SORT_READERS: SortReaders<DailyAttendanceSortField, DailyAttendanceItemDto> = {
  fullName: ({ fullName }) => fullName,
  departmentName: ({ departmentName }) => departmentName,
  shiftStartTime: ({ shiftStartTime }) => shiftStartTime,
  checkInAt: ({ checkInAt }) => checkInAt,
  checkOutAt: ({ checkOutAt }) => checkOutAt,
  status: ({ status }) => Object.values(AttendanceStatus).indexOf(status),
};

@Injectable()
export class AttendanceQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly workingCalendarQueries: WorkingCalendarQueries,
    private readonly shiftAssignmentQueries: ShiftAssignmentQueries,
    private readonly leaveRequestQueries: LeaveRequestQueries,
  ) {}

  async getOwnToday(user: CurrentUser): Promise<AttendanceDayDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
    return this.getDay(employeeId, getToday(new Date()));
  }

  async getOwnMonth(user: CurrentUser, month: string): Promise<AttendanceMonthDto> {
    const employeeId = await this.requireOwnEmployeeId(user);
    const today = getToday(new Date());
    const history = await this.shiftAssignmentQueries.getStaffHistory(employeeId);
    const ends = [getLastDayOfMonth(month), today, history.lastWorkingDay].filter(
      (day): day is string => day !== null,
    );
    const from = [`${month}-01`, history.startDate].sort().at(-1) ?? `${month}-01`;
    const to = ends.sort()[0];
    if (to < from) {
      return { month, days: [] };
    }
    const [days, leaves, records] = await Promise.all([
      this.workingCalendarQueries.getDays(from, to),
      this.leaveRequestQueries.listApprovedLeaveDays(from, to, employeeId),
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
      this.shiftAssignmentQueries.listStaffOn(query.date, query),
      this.workingCalendarQueries.getDays(query.date, query.date),
      this.leaveRequestQueries.listApprovedLeaveDays(query.date, query.date),
      this.administrationQueries.getApprover(user),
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

  async getDay(employeeId: string, date: string): Promise<AttendanceDayDto> {
    const [[day], shift, leaves, record] = await Promise.all([
      this.workingCalendarQueries.getDays(date, date),
      this.shiftAssignmentQueries.getShiftOn(employeeId, date),
      this.leaveRequestQueries.listApprovedLeaveDays(date, date, employeeId),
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
    const history = await this.shiftAssignmentQueries.getStaffHistory(employeeId);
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
    const employeeId = await this.administrationQueries.getEmployeeIdOf(user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }

  /** The records of the day without a check-out whose employee was not reminded yet. */
  async listMissingCheckouts(
    day: string,
  ): Promise<{ id: string; employeeId: string; employeeName: string }[]> {
    const records = await this.prisma.attendanceRecord.findMany({
      where: { workDate: parseDay(day), checkOutAt: null, checkoutReminderSentAt: null },
      select: { id: true, employeeId: true, employee: { select: { fullName: true } } },
    });
    return records.map(({ id, employeeId, employee }) => ({
      id,
      employeeId,
      employeeName: employee.fullName,
    }));
  }
}
