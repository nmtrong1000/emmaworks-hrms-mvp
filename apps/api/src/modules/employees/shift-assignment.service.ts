import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  type AuditEntryInput,
  AuditLogService,
  type DatabaseClient,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import {
  formatDay,
  formatOptionalDay,
  getToday,
  parseDay,
  toDayFilter,
} from '@api/common/datetime/date';
import { toTimeOfDay } from '@api/common/datetime/time';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, EmployeeStatus } from '@api/generated/prisma/enums';
import {
  AdministrationService,
  canApprove,
} from '@api/modules/administration/administration.service';
import type {
  AssignShiftDto,
  AssignmentSortField,
  ListShiftAssignmentsQueryDto,
  ShiftAssignmentDto,
} from './dto/shift-assignment.dto';
import { EmployeesErrorCode } from './employees.errors';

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

const SHIFT_TIMES = { select: { name: true, startMinute: true, endMinute: true } } as const;

type AssignmentWithShift = Prisma.ShiftAssignmentGetPayload<{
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

function toAssignmentDto(assignment: AssignmentWithShift): ShiftAssignmentDto {
  return {
    id: assignment.id,
    effectiveFrom: formatDay(assignment.effectiveFrom),
    shiftId: assignment.shiftId,
    shiftName: assignment.shift.name,
    startTime: toTimeOfDay(assignment.shift.startMinute),
    endTime: toTimeOfDay(assignment.shift.endMinute),
  };
}

function toAssignmentAudit(
  actorAccountId: string | null,
  action: AuditAction,
  assignment: { id: string; employeeId: string; shiftId: string; effectiveFrom: Date },
): AuditEntryInput {
  const snapshot = {
    shiftId: assignment.shiftId,
    effectiveFrom: formatDay(assignment.effectiveFrom),
  };
  return {
    actorAccountId,
    action,
    entityType: AuditEntityType.SHIFT_ASSIGNMENT,
    entityId: assignment.id,
    employeeId: assignment.employeeId,
    changes:
      action === AuditAction.DELETE ? listChanges(snapshot, null) : listChanges(null, snapshot),
  };
}

/** The shift of each employee from a date, and the staff lists the Attendance module reads. */
@Injectable()
export class ShiftAssignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
  ) {}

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

  /** A second assignment on the same date replaces the first. */
  async assign(
    employeeId: string,
    input: AssignShiftDto,
    actor: CurrentUser,
  ): Promise<ShiftAssignmentDto> {
    const employee = await this.findEmployee(employeeId);
    if (employee.status === EmployeeStatus.RESIGNED) {
      throw new BusinessException(EmployeesErrorCode.RESIGNED, 'The employee has resigned');
    }
    await this.refuseOwnShift(employeeId, actor);
    if (input.effectiveFrom < getToday(new Date())) {
      throw new BusinessException(
        EmployeesErrorCode.SHIFT_DATE_IN_PAST,
        'A new shift starts today or later',
      );
    }
    const actorAccountId = await this.administration.getActorAccountId(actor);
    const effectiveFrom = parseDay(input.effectiveFrom);
    return this.prisma
      .$transaction(async (client) => {
        const existing = await client.shiftAssignment.findUnique({
          where: { employeeId_effectiveFrom: { employeeId, effectiveFrom } },
        });
        const saved = await client.shiftAssignment.upsert({
          where: { employeeId_effectiveFrom: { employeeId, effectiveFrom } },
          create: { employeeId, shiftId: input.shiftId, effectiveFrom },
          update: { shiftId: input.shiftId },
          include: { shift: SHIFT_TIMES },
        });
        await this.auditLog.record(client, {
          ...toAssignmentAudit(actorAccountId, AuditAction.CREATE, saved),
          ...(existing === null
            ? {}
            : {
                action: AuditAction.UPDATE,
                changes: listChanges({ shiftId: existing.shiftId }, { shiftId: saved.shiftId }),
              }),
        });
        return toAssignmentDto(saved);
      })
      .catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
          throw new NotFoundException('No such shift');
        }
        throw error;
      });
  }

  async deleteAssignment(
    employeeId: string,
    assignmentId: string,
    actor: CurrentUser,
  ): Promise<void> {
    await this.refuseOwnShift(employeeId, actor);
    const actorAccountId = await this.administration.getActorAccountId(actor);
    await this.prisma.$transaction(async (client) => {
      const assignment = await client.shiftAssignment.findFirst({
        where: { id: assignmentId, employeeId },
      });
      if (assignment === null) {
        throw new NotFoundException('No such shift assignment');
      }
      if (formatDay(assignment.effectiveFrom) <= getToday(new Date())) {
        throw new BusinessException(
          EmployeesErrorCode.SHIFT_ASSIGNMENT_STARTED,
          'The shift has started; earlier days keep it',
        );
      }
      await client.shiftAssignment.delete({ where: { id: assignmentId } });
      await this.auditLog.record(
        client,
        toAssignmentAudit(actorAccountId, AuditAction.DELETE, assignment),
      );
    });
  }

  async assignFirstShift(
    client: DatabaseClient,
    employee: { id: string; startDate: Date },
    shiftId: string,
    actorAccountId: string | null,
  ): Promise<void> {
    const created = await client.shiftAssignment.create({
      data: { employeeId: employee.id, shiftId, effectiveFrom: employee.startDate },
    });
    await this.auditLog.record(
      client,
      toAssignmentAudit(actorAccountId, AuditAction.CREATE, created),
    );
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

  private async refuseOwnShift(employeeId: string, actor: CurrentUser): Promise<void> {
    if (!canApprove(await this.administration.getApprover(actor), employeeId)) {
      throw new BusinessException(
        EmployeesErrorCode.OWN_PROFILE,
        'Another active HR user sets your shift',
      );
    }
  }

  private async findEmployee(id: string) {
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
}
