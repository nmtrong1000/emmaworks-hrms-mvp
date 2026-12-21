import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  addDays,
  formatDay,
  formatHalfDays,
  getLastDayOfMonth,
  getToday,
  parseDay,
} from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortReaders, type SortValue, sortItems } from '@api/common/http/list-query';
import { Paged } from '@api/common/http/paged';
import type { AttendanceRecord } from '@api/generated/prisma/client';
import { CorrectionRequestStatus, OvertimeRequestStatus } from '@api/generated/prisma/enums';
import { canApprove } from '@api/modules/administration/administration.queries';
import {
  type CalendarDay,
  CalendarDayType,
  WorkingCalendarQueries,
} from '@api/modules/administration/working-calendar.queries';
import {
  type StaffHistory,
  ShiftAssignmentQueries,
} from '@api/modules/employees/shift-assignment.queries';
import {
  type ApprovedLeaveDay,
  LeaveRequestQueries,
} from '@api/modules/leave/leave-request.queries';
import { AttendanceErrorCode } from './attendance.errors';
import type {
  EmployeeTimesheetDto,
  ListTimesheetsQueryDto,
  MissingCheckOutDto,
  TimesheetDayDto,
  TimesheetDto,
  TimesheetMonthDto,
  TimesheetSortField,
} from './dto/timesheet.dto';
import { findShiftOn, toAttendanceDayDto } from './helpers/day-status';
import { formatHours, getCountedMinutes, sumOvertime } from './helpers/overtime';
import { countDays, countLeaveHalfDays, sumLeaves } from './helpers/timesheet';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { AttendanceQueries } from './attendance.queries';

type ProfileSortField = 'fullName' | 'departmentName';
type TotalSortField = Exclude<TimesheetSortField, ProfileSortField>;

const PROFILE_SORT_READERS: SortReaders<ProfileSortField, StaffHistory> = {
  fullName: ({ fullName }) => fullName,
  departmentName: ({ departmentName }) => departmentName,
};
const TOTAL_SORT_READERS: SortReaders<TotalSortField, TimesheetDto> = {
  workedDays: ({ workedDays }) => Number(workedDays),
  absentDays: ({ absentDays }) => Number(absentDays),
  incompleteDays: ({ incompleteDays }) => Number(incompleteDays),
  lateArrivals: ({ lateArrivals }) => lateArrivals,
  paidLeaveDays: ({ paidLeaveDays }) => Number(paidLeaveDays),
  unpaidLeaveDays: ({ unpaidLeaveDays }) => Number(unpaidLeaveDays),
  overtimeHours: (timesheet) =>
    Number(timesheet.weekdayOvertimeHours) +
    Number(timesheet.restDayOvertimeHours) +
    Number(timesheet.publicHolidayOvertimeHours),
};

function isProfileSort(
  sort: SortValue<TimesheetSortField> | undefined,
): sort is SortValue<ProfileSortField> | undefined {
  return (
    sort === undefined ||
    sort === 'fullName' ||
    sort === '-fullName' ||
    sort === 'departmentName' ||
    sort === '-departmentName'
  );
}

export interface EmployeeMonth {
  readonly timesheet: TimesheetDto;
  readonly days: readonly TimesheetDayDto[];
}

export interface TimesheetExportData {
  readonly month: string;
  readonly countedTo: string;
  readonly provisional: boolean;
  readonly employees: readonly EmployeeMonth[];
}

interface Period {
  readonly month: string;
  readonly from: string;
  readonly monthEnd: string;
  readonly countedTo: string | null;
  readonly provisional: boolean;
}

interface StaffDay {
  readonly day: CalendarDay;
  readonly type: CalendarDayType;
  readonly record: AttendanceRecord | undefined;
  readonly leaves: readonly ApprovedLeaveDay[];
  readonly overtimeMinutes: number;
}

interface StaffMonth {
  readonly member: StaffHistory;
  readonly days: readonly StaffDay[];
}

function getKey(employeeId: string, date: string): string {
  return `${employeeId} ${date}`;
}

function groupByKey<T>(items: readonly T[], getItemKey: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = getItemKey(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

/** The current month counts up to yesterday, as today is not over. */
function getPeriod(month: string): Period {
  const today = getToday();
  const from = `${month}-01`;
  if (from > today) {
    throw new BusinessException(
      AttendanceErrorCode.MONTH_IN_FUTURE,
      'A timesheet shows this month and earlier months',
    );
  }
  const monthEnd = getLastDayOfMonth(month);
  const provisional = today <= monthEnd;
  const lastDay = provisional ? addDays(today, -1) : monthEnd;
  return { month, from, monthEnd, countedTo: lastDay < from ? null : lastDay, provisional };
}

function countWorkingDays(calendar: readonly CalendarDay[]): number {
  return calendar.filter((day) => day.type === CalendarDayType.WORKING_DAY).length;
}

function sumHalfDays(totals: readonly { readonly halfDays: number }[]): string {
  return formatHalfDays(totals.reduce((sum, { halfDays }) => sum + halfDays, 0));
}

function toTimesheetDto(
  { member, days }: StaffMonth,
  period: Period,
  monthWorkingDays: number,
): TimesheetDto {
  const counts = countDays(
    days.map(({ day, type, record, leaves }) => ({
      date: day.date,
      type,
      record: record ?? null,
      leaveParts: leaves.map(({ part }) => part),
    })),
  );
  const leaveTotals = sumLeaves(days);
  const overtime = sumOvertime(days);
  return {
    month: period.month,
    countedTo: period.countedTo,
    provisional: period.provisional,
    monthWorkingDays,
    employeeId: member.id,
    employeeCode: member.code,
    fullName: member.fullName,
    departmentName: member.departmentName,
    workingDays: counts.workingDays,
    publicHolidays: counts.publicHolidays,
    workedDays: formatHalfDays(counts.workedHalfDays),
    absentDays: formatHalfDays(counts.absentHalfDays),
    incompleteDays: formatHalfDays(counts.incompleteHalfDays),
    lateArrivals: counts.lateArrivals,
    paidLeaveDays: sumHalfDays(leaveTotals.filter(({ paid }) => paid)),
    unpaidLeaveDays: sumHalfDays(leaveTotals.filter(({ paid }) => !paid)),
    leaveDays: leaveTotals.map(({ leaveTypeId, leaveTypeName, paid, halfDays }) => ({
      leaveTypeId,
      leaveTypeName,
      paid,
      days: formatHalfDays(halfDays),
    })),
    weekdayOvertimeHours: formatHours(overtime.weekdayMinutes),
    restDayOvertimeHours: formatHours(overtime.restDayMinutes),
    publicHolidayOvertimeHours: formatHours(overtime.publicHolidayMinutes),
    checkedInOnLeaveDates: [...counts.checkedInOnLeaveDates],
  };
}

function toTimesheetDayDto(staffDay: StaffDay, member: StaffHistory): TimesheetDayDto {
  const { day, record, leaves, overtimeMinutes } = staffDay;
  const facts = {
    day,
    shift: findShiftOn(member.assignments, day.date),
    record,
    leaveParts: leaves.map(({ part }) => part),
  };
  return Object.assign(toAttendanceDayDto(facts, getToday()), {
    leaves: leaves.map(({ leaveTypeName, paid, part }) => ({ leaveTypeName, paid, part })),
    overtimeMinutes,
  });
}

@Injectable()
export class TimesheetQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly workingCalendarQueries: WorkingCalendarQueries,
    private readonly shiftAssignmentQueries: ShiftAssignmentQueries,
    private readonly attendanceQueries: AttendanceQueries,
    private readonly leaveRequestQueries: LeaveRequestQueries,
  ) {}

  /**
   * Paging runs in memory: at most 100 employees. A sort by a total needs the month of all of them;
   * any other needs only those of the page.
   */
  async list(query: ListTimesheetsQueryDto): Promise<Paged<TimesheetDto>> {
    const { sort } = query;
    const period = getPeriod(query.month);
    const staff = await this.shiftAssignmentQueries.listStaffHistories(
      period.from,
      period.countedTo ?? period.from,
      query,
    );
    if (isProfileSort(sort)) {
      const page = Paged.slice(sortItems(staff, sort, PROFILE_SORT_READERS), query);
      return Paged.of(await this.buildTimesheets(period, page.items), page.total, query);
    }
    const timesheets = await this.buildTimesheets(period, staff);
    return Paged.slice(sortItems(timesheets, sort, TOTAL_SORT_READERS), query);
  }

  private async buildTimesheets(
    period: Period,
    staff: readonly StaffHistory[],
  ): Promise<TimesheetDto[]> {
    const { calendar, months } = await this.build(period, staff);
    const monthWorkingDays = countWorkingDays(calendar);
    return months.map((month) => toTimesheetDto(month, period, monthWorkingDays));
  }

  async getMonth(month: string): Promise<TimesheetMonthDto> {
    const period = getPeriod(month);
    const calendar = await this.workingCalendarQueries.getDays(period.from, period.monthEnd);
    const blockers =
      period.countedTo === null
        ? { pendingCorrections: 0, pendingOvertime: 0, pendingLeave: 0, missingCheckOuts: [] }
        : await this.findBlockers(period.from, period.countedTo, calendar);
    return {
      month,
      countedTo: period.countedTo,
      provisional: period.provisional,
      monthWorkingDays: countWorkingDays(calendar),
      ...blockers,
      canExport:
        period.countedTo !== null &&
        blockers.pendingCorrections + blockers.pendingOvertime + blockers.pendingLeave === 0 &&
        blockers.missingCheckOuts.length === 0,
    };
  }

  async getOfEmployee(
    employeeId: string,
    month: string,
    user: CurrentUser,
  ): Promise<EmployeeTimesheetDto> {
    const period = getPeriod(month);
    const [member, approver] = await Promise.all([
      this.shiftAssignmentQueries.getStaffHistory(employeeId),
      this.administrationQueries.getApprover(user),
    ]);
    const { calendar, months } = await this.build(period, [member]);
    return {
      timesheet: toTimesheetDto(months[0], period, countWorkingDays(calendar)),
      canCorrect: canApprove(approver, employeeId),
      days: months[0].days.map((day) => toTimesheetDayDto(day, member)),
    };
  }

  async getOwn(user: CurrentUser, month: string): Promise<TimesheetDto> {
    const period = getPeriod(month);
    const employeeId = await this.attendanceQueries.requireOwnEmployeeId(user);
    const member = await this.shiftAssignmentQueries.getStaffHistory(employeeId);
    const { calendar, months } = await this.build(period, [member]);
    return toTimesheetDto(months[0], period, countWorkingDays(calendar));
  }

  /** The whole company, as the accountant needs everyone. */
  async getExportData(month: string): Promise<TimesheetExportData> {
    const { canExport } = await this.getMonth(month);
    const period = getPeriod(month);
    if (!canExport || period.countedTo === null) {
      throw new BusinessException(
        AttendanceErrorCode.TIMESHEET_NOT_READY,
        'The month has pending requests, missing check-outs or no counted day yet',
      );
    }
    const staff = await this.shiftAssignmentQueries.listStaffHistories(
      period.from,
      period.countedTo,
      {},
    );
    const { calendar, months } = await this.build(period, staff);
    const monthWorkingDays = countWorkingDays(calendar);
    return {
      month,
      countedTo: period.countedTo,
      provisional: period.provisional,
      employees: months.map((staffMonth) => ({
        timesheet: toTimesheetDto(staffMonth, period, monthWorkingDays),
        days: staffMonth.days.map((day) => toTimesheetDayDto(day, staffMonth.member)),
      })),
    };
  }

  private async build(
    period: Period,
    staff: readonly StaffHistory[],
  ): Promise<{ calendar: CalendarDay[]; months: StaffMonth[] }> {
    const { from, monthEnd, countedTo } = period;
    if (countedTo === null) {
      const calendar = await this.workingCalendarQueries.getDays(from, monthEnd);
      return { calendar, months: staff.map((member) => ({ member, days: [] })) };
    }
    const where = {
      employeeId: { in: staff.map(({ id }) => id) },
      workDate: { gte: parseDay(from), lte: parseDay(countedTo) },
    };
    const [calendar, records, overtime, leaves] = await Promise.all([
      this.workingCalendarQueries.getDays(from, monthEnd),
      this.prisma.attendanceRecord.findMany({ where }),
      this.prisma.overtimeRequest.findMany({
        where: { ...where, status: OvertimeRequestStatus.APPROVED },
        select: { employeeId: true, workDate: true, startAt: true, endAt: true },
      }),
      this.leaveRequestQueries.listApprovedLeaveDays(
        from,
        countedTo,
        staff.length === 1 ? staff[0].id : undefined,
      ),
    ]);
    const recordByKey = new Map(
      records.map((record) => [getKey(record.employeeId, formatDay(record.workDate)), record]),
    );
    const overtimeByKey = groupByKey(overtime, (item) =>
      getKey(item.employeeId, formatDay(item.workDate)),
    );
    const leavesByKey = groupByKey(leaves, (item) => getKey(item.employeeId, item.date));
    const months = staff.map((member) => ({
      member,
      days: calendar
        .filter(
          ({ date }) =>
            date <= countedTo &&
            date >= member.startDate &&
            (member.lastWorkingDay === null || date <= member.lastWorkingDay),
        )
        .map((day): StaffDay => {
          const key = getKey(member.id, day.date);
          const record = recordByKey.get(key);
          return {
            day,
            type: day.type,
            record,
            leaves: leavesByKey.get(key) ?? [],
            overtimeMinutes: (overtimeByKey.get(key) ?? []).reduce(
              (minutes, approved) => minutes + getCountedMinutes(approved, record),
              0,
            ),
          };
        }),
    }));
    return { calendar, months };
  }

  private async findBlockers(from: string, to: string, calendar: readonly CalendarDay[]) {
    const workDate = { gte: parseDay(from), lte: parseDay(to) };
    const [pendingCorrections, pendingOvertime, pendingLeave, open, leaves] = await Promise.all([
      this.prisma.correctionRequest.count({
        where: { status: CorrectionRequestStatus.PENDING, workDate },
      }),
      this.prisma.overtimeRequest.count({
        where: { status: OvertimeRequestStatus.PENDING, workDate },
      }),
      this.leaveRequestQueries.countPendingBetween(from, to),
      this.prisma.attendanceRecord.findMany({
        where: { checkOutAt: null, workDate },
        select: {
          employeeId: true,
          workDate: true,
          employee: { select: { fullName: true, startDate: true, lastWorkingDay: true } },
        },
        orderBy: [{ workDate: 'asc' }, { employee: { fullName: 'asc' } }],
      }),
      this.leaveRequestQueries.listApprovedLeaveDays(from, to),
    ]);
    const workingDates = new Set(
      calendar.filter(({ type }) => type === CalendarDayType.WORKING_DAY).map(({ date }) => date),
    );
    const leavesByKey = groupByKey(leaves, (item) => getKey(item.employeeId, item.date));
    const missingCheckOuts = open
      // HR cannot correct a day outside the working period, so it must not stop the export.
      .filter(
        ({ workDate: date, employee }) =>
          date >= employee.startDate &&
          (employee.lastWorkingDay === null || date <= employee.lastWorkingDay),
      )
      .map((record): MissingCheckOutDto => ({
        employeeId: record.employeeId,
        fullName: record.employee.fullName,
        date: formatDay(record.workDate),
      }))
      .filter(({ employeeId, date }) => {
        const parts = (leavesByKey.get(getKey(employeeId, date)) ?? []).map(({ part }) => part);
        return !(workingDates.has(date) && countLeaveHalfDays(parts) === 2);
      });
    return { pendingCorrections, pendingOvertime, pendingLeave, missingCheckOuts };
  }
}
