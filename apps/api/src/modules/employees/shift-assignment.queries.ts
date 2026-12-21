import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, formatOptionalDay, parseDay, toDayFilter } from '@api/common/datetime/date';
import { toTimeOfDay } from '@api/common/datetime/time';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import type {
  AssignmentSortField,
  ListShiftAssignmentsQueryDto,
  ShiftAssignmentDto,
} from './dto/shift-assignment.dto';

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

const ASSIGNMENT_SORT_COLUMNS: SortColumns<
  AssignmentSortField,
  Prisma.ShiftAssignmentOrderByWithRelationInput
> = {
  shiftName: (direction) => ({ shift: { name: direction } }),
  effectiveFrom: (direction) => ({ effectiveFrom: direction }),
};

export const SHIFT_TIMES = { select: { name: true, startMinute: true, endMinute: true } } as const;

export type AssignmentWithShift = Prisma.ShiftAssignmentGetPayload<{
  include: { shift: typeof SHIFT_TIMES };
}>;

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

export function toAssignmentDto(assignment: AssignmentWithShift): ShiftAssignmentDto {
  return {
    id: assignment.id,
    effectiveFrom: formatDay(assignment.effectiveFrom),
    shiftId: assignment.shiftId,
    shiftName: assignment.shift.name,
    startTime: toTimeOfDay(assignment.shift.startMinute),
    endTime: toTimeOfDay(assignment.shift.endMinute),
  };
}

@Injectable()
export class ShiftAssignmentQueries {
  constructor(private readonly prisma: PrismaService) {}

  async listAssignments(
    employeeId: string,
    query: ListShiftAssignmentsQueryDto,
  ): Promise<Paged<ShiftAssignmentDto>> {
    await this.findEmployee(employeeId);
    const where: Prisma.ShiftAssignmentWhereInput = {
      employeeId,
      effectiveFrom: toDayFilter(query),
      AND: [
        { shiftId: { in: query.shiftId } },
        query.q === undefined
          ? {}
          : { shiftId: { in: await findIdsByText(this.prisma, 'shifts', ['name'], query.q) } },
      ],
    };
    const [assignments, total] = await Promise.all([
      this.prisma.shiftAssignment.findMany({
        where,
        include: { shift: SHIFT_TIMES },
        orderBy: buildOrderBy(query.sort, ASSIGNMENT_SORT_COLUMNS, [{ effectiveFrom: 'desc' }]),
        ...getPageWindow(query),
      }),
      this.prisma.shiftAssignment.count({ where }),
    ]);
    return Paged.of(assignments.map(toAssignmentDto), total, query);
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

  async findEmployee(id: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return employee;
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

  async get(id: string): Promise<ShiftAssignmentDto> {
    const assignment = await this.prisma.shiftAssignment.findUniqueOrThrow({
      where: { id },
      include: { shift: SHIFT_TIMES },
    });
    return toAssignmentDto(assignment);
  }
}
