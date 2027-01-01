import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { type PayPeriod, getPayPeriod } from '@api/common/pay-periods/pay-period';
import { findIdsByText } from '@api/common/database/text-search';
import {
  type CalendarDay,
  buildOverlapFilter,
  toCalendarDays,
} from '@api/common/datetime/calendar-day';
import { formatDay, formatOptionalDay, listDays, parseDay } from '@api/common/datetime/date';
import { type LeaveDayPart, getDayPart, toPeriod } from '@api/common/datetime/leave-period';
import type { Prisma } from '@api/generated/prisma/client';
import { LeaveRequestStatus } from '@api/generated/prisma/enums';

export interface ShiftTimes {
  readonly name: string;
  readonly startMinute: number;
  readonly endMinute: number;
}

export interface StaffMember {
  readonly id: string;
  readonly code: string;
  readonly fullName: string;
  readonly departmentId: string;
  readonly departmentName: string;
  readonly shift: ShiftTimes | null;
}

export interface StaffHistory {
  readonly id: string;
  readonly code: string;
  readonly fullName: string;
  readonly departmentName: string;
  readonly startDate: string;
  readonly lastWorkingDay: string | null;
  readonly assignments: readonly { readonly effectiveFrom: string; readonly shift: ShiftTimes }[];
}

export interface StaffFilter {
  readonly departmentId?: readonly string[];
  readonly shiftId?: readonly string[];
  readonly q?: string;
}

export interface ApprovedLeaveDay {
  readonly employeeId: string;
  readonly date: string;
  readonly part: LeaveDayPart;
  readonly leaveTypeId: string;
  readonly leaveTypeName: string;
  readonly paid: boolean;
}

const SHIFT_TIMES = { select: { name: true, startMinute: true, endMinute: true } } as const;

const STAFF_HISTORY = {
  id: true,
  code: true,
  fullName: true,
  department: { select: { name: true } },
  startDate: true,
  lastWorkingDay: true,
  shiftAssignments: {
    select: { effectiveFrom: true, shift: SHIFT_TIMES },
    orderBy: { effectiveFrom: 'asc' },
  },
} as const satisfies Prisma.EmployeeSelect;

function toStaffHistory(
  employee: Prisma.EmployeeGetPayload<{ select: typeof STAFF_HISTORY }>,
): StaffHistory {
  return {
    id: employee.id,
    code: employee.code,
    fullName: employee.fullName,
    departmentName: employee.department.name,
    startDate: formatDay(employee.startDate),
    lastWorkingDay: formatOptionalDay(employee.lastWorkingDay),
    assignments: employee.shiftAssignments.map((assignment) => ({
      effectiveFrom: formatDay(assignment.effectiveFrom),
      shift: toShiftTimes(assignment.shift),
    })),
  };
}

function toShiftTimes(shift: ShiftTimes): ShiftTimes {
  return { name: shift.name, startMinute: shift.startMinute, endMinute: shift.endMinute };
}

/** Who works on a day, in which shift, and who is on leave. */
@Injectable()
export class WorkScheduleQueries {
  constructor(private readonly prisma: PrismaService) {}

  async getPayPeriod(month: string): Promise<PayPeriod> {
    const cutOffs = await this.prisma.payPeriodCutOff.findMany({
      select: { fromMonth: true, cutOffDay: true },
    });
    return getPayPeriod(month, cutOffs);
  }

  async listCalendarDays(from: string, to: string): Promise<CalendarDay[]> {
    const entries = await this.prisma.workingCalendarEntry.findMany({
      where: buildOverlapFilter(from, to),
    });
    return toCalendarDays(entries, from, to);
  }

  async getShiftOn(employeeId: string, day: string): Promise<ShiftTimes | null> {
    const assignment = await this.prisma.shiftAssignment.findFirst({
      where: { employeeId, effectiveFrom: { lte: parseDay(day) } },
      include: { shift: SHIFT_TIMES },
      orderBy: { effectiveFrom: 'desc' },
    });
    return assignment === null ? null : toShiftTimes(assignment.shift);
  }

  async listStaffOn(day: string, filter: StaffFilter): Promise<StaffMember[]> {
    const date = parseDay(day);
    const employees = await this.prisma.employee.findMany({
      where: await this.getStaffWhere(day, day, filter),
      orderBy: [{ fullName: 'asc' }, { code: 'asc' }],
      select: {
        id: true,
        code: true,
        fullName: true,
        departmentId: true,
        department: { select: { name: true } },
        shiftAssignments: {
          where: { effectiveFrom: { lte: date } },
          include: { shift: SHIFT_TIMES },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
      },
    });
    return employees.flatMap((employee) => {
      const assignment = employee.shiftAssignments.at(0);
      const isOnShift =
        filter.shiftId === undefined ||
        (assignment !== undefined && filter.shiftId.includes(assignment.shiftId));
      if (!isOnShift) {
        return [];
      }
      return {
        id: employee.id,
        code: employee.code,
        fullName: employee.fullName,
        departmentId: employee.departmentId,
        departmentName: employee.department.name,
        shift: assignment === undefined ? null : toShiftTimes(assignment.shift),
      };
    });
  }

  /** The employees who work at least one day of the period, by name. */
  async listStaffHistories(from: string, to: string, filter: StaffFilter): Promise<StaffHistory[]> {
    const employees = await this.prisma.employee.findMany({
      where: await this.getStaffWhere(from, to, filter),
      orderBy: [{ fullName: 'asc' }, { code: 'asc' }],
      select: STAFF_HISTORY,
    });
    return employees.map(toStaffHistory);
  }

  async getStaffHistory(employeeId: string): Promise<StaffHistory> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: STAFF_HISTORY,
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return toStaffHistory(employee);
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
        ...buildOverlapFilter(from, to),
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

  private async getStaffWhere(
    from: string,
    to: string,
    filter: StaffFilter,
  ): Promise<Prisma.EmployeeWhereInput> {
    return {
      startDate: { lte: parseDay(to) },
      OR: [{ lastWorkingDay: null }, { lastWorkingDay: { gte: parseDay(from) } }],
      departmentId:
        filter.departmentId === undefined ? undefined : { in: [...filter.departmentId] },
      id:
        filter.q === undefined
          ? undefined
          : {
              in: await findIdsByText(this.prisma, 'employees', ['full_name', 'code'], filter.q),
            },
    };
  }
}
