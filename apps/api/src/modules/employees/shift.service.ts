import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  type AuditEntryInput,
  AuditLogService,
  type DatabaseClient,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { rethrowConflict } from '@api/common/database/prisma-errors';
import { formatDay, getToday, parseDay } from '@api/common/http/dates';
import { toMinutes, toTimeOfDay } from '@api/common/http/time-of-day';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type ListQueryDto, Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma, type Shift } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, EmployeeStatus } from '@api/generated/prisma/enums';
import { AdministrationService } from '@api/modules/administration/administration.service';
import type { AssignShiftDto, SaveShiftDto, ShiftAssignmentDto, ShiftDto } from './dto/shift.dto';
import { EmployeesErrorCode } from './employees.errors';

/** The times of a shift, in minutes after midnight. */
export interface ShiftTimes {
  readonly name: string;
  readonly startMinute: number;
  readonly endMinute: number;
}

/** An employee who works on a day, as the Attendance module sees them. */
export interface StaffMember {
  readonly id: string;
  readonly code: string;
  readonly fullName: string;
  readonly departmentId: string;
  readonly departmentName: string;
  /** Null only for an employee who has no shift yet. */
  readonly shift: ShiftTimes | null;
}

/** An employee's working period and shifts, oldest first, as the Attendance module sees them. */
export interface StaffHistory {
  readonly startDate: string;
  readonly lastWorkingDay: string | null;
  readonly assignments: readonly { readonly effectiveFrom: string; readonly shift: ShiftTimes }[];
}

export interface StaffFilter {
  readonly departmentId?: string;
  readonly q?: string;
}

/** The fields of a shift that assignments and attendance need. */
const SHIFT_TIMES = { select: { name: true, startMinute: true, endMinute: true } } as const;

type AssignmentWithShift = Prisma.ShiftAssignmentGetPayload<{
  include: { shift: typeof SHIFT_TIMES };
}>;

function toShiftTimes(shift: ShiftTimes): ShiftTimes {
  return { name: shift.name, startMinute: shift.startMinute, endMinute: shift.endMinute };
}

function toShiftDto(shift: Shift, employeeCount: number): ShiftDto {
  return {
    id: shift.id,
    name: shift.name,
    startTime: toTimeOfDay(shift.startMinute),
    endTime: toTimeOfDay(shift.endMinute),
    employeeCount,
  };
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

function toShiftSnapshot(shift: Pick<SaveShiftDto, 'name' | 'startTime' | 'endTime'>) {
  return { name: shift.name, startTime: shift.startTime, endTime: shift.endTime };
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

/** The latest assignment on or before `day`, from a list sorted newest first. */
function pickShiftOn<T extends { effectiveFrom: Date }>(
  assignments: readonly T[],
  day: string,
): T | undefined {
  return assignments.find((assignment) => formatDay(assignment.effectiveFrom) <= day);
}

/** A shift ends after it starts, on the same day (BRD 5.1). */
function checkTimes(input: SaveShiftDto): void {
  if (toMinutes(input.endTime) <= toMinutes(input.startTime)) {
    throw new BusinessException(
      EmployeesErrorCode.SHIFT_ENDS_BEFORE_START,
      'A shift ends after it starts, on the same day',
    );
  }
}

/**
 * Shifts and each employee's shift from a date (BRD 4.1, 5.1); part of HLD C3 "Employees". The
 * Attendance module reads employees and their shifts through it.
 */
@Injectable()
export class ShiftService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
  ) {}

  // Shifts

  async list(query: ListQueryDto): Promise<Paged<ShiftDto>> {
    const where: Prisma.ShiftWhereInput =
      query.q === undefined ? {} : { name: { contains: query.q, mode: 'insensitive' } };
    const [shifts, total, counts] = await Promise.all([
      this.prisma.shift.findMany({ where, orderBy: { name: 'asc' }, ...getPageWindow(query) }),
      this.prisma.shift.count({ where }),
      this.countEmployeesByShift(getToday(new Date())),
    ]);
    return Paged.of(
      shifts.map((shift) => toShiftDto(shift, counts.get(shift.id) ?? 0)),
      total,
      query,
    );
  }

  /** Employees who have no shift yet get this one from their start date (Open question 3). */
  async create(input: SaveShiftDto, actor: CurrentUser): Promise<ShiftDto> {
    checkTimes(input);
    const actorAccountId = await this.administration.getActorAccountId(actor);
    return this.prisma
      .$transaction(async (client) => {
        const created = await client.shift.create({
          data: {
            name: input.name,
            startMinute: toMinutes(input.startTime),
            endMinute: toMinutes(input.endTime),
          },
        });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.SHIFT,
          entityId: created.id,
          changes: listChanges(null, toShiftSnapshot(input)),
        });
        const assigned = await this.assignToEmployeesWithoutShift(
          client,
          created.id,
          actorAccountId,
        );
        return toShiftDto(created, assigned);
      })
      .catch(rethrowConflict('A shift with this name exists'));
  }

  /** Past days keep the times they had: attendance records copy them (Open question 5). */
  async update(id: string, input: SaveShiftDto, actor: CurrentUser): Promise<ShiftDto> {
    checkTimes(input);
    const actorAccountId = await this.administration.getActorAccountId(actor);
    const updated = await this.prisma
      .$transaction(async (client) => {
        const before = await client.shift.findUnique({ where: { id } });
        if (before === null) {
          throw new NotFoundException('No such shift');
        }
        const shift = await client.shift.update({
          where: { id },
          data: {
            name: input.name,
            startMinute: toMinutes(input.startTime),
            endMinute: toMinutes(input.endTime),
          },
        });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.SHIFT,
          entityId: id,
          changes: listChanges(toShiftSnapshot(toShiftDto(before, 0)), toShiftSnapshot(input)),
        });
        return shift;
      })
      .catch(rethrowConflict('A shift with this name exists'));
    const counts = await this.countEmployeesByShift(getToday(new Date()));
    return toShiftDto(updated, counts.get(id) ?? 0);
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    const actorAccountId = await this.administration.getActorAccountId(actor);
    await this.prisma.$transaction(async (client) => {
      const shift = await client.shift.findUnique({
        where: { id },
        include: { _count: { select: { assignments: true } } },
      });
      if (shift === null) {
        throw new NotFoundException('No such shift');
      }
      if (shift._count.assignments > 0) {
        throw new BusinessException(
          EmployeesErrorCode.SHIFT_IN_USE,
          'Employees have or had the shift',
        );
      }
      await client.shift.delete({ where: { id } });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.DELETE,
        entityType: AuditEntityType.SHIFT,
        entityId: id,
        changes: listChanges(toShiftSnapshot(toShiftDto(shift, 0)), null),
      });
    });
  }

  // Shift assignments

  async listAssignments(
    employeeId: string,
    query: ListQueryDto,
  ): Promise<Paged<ShiftAssignmentDto>> {
    await this.findEmployee(employeeId);
    const where = { employeeId };
    const [assignments, total] = await Promise.all([
      this.prisma.shiftAssignment.findMany({
        where,
        include: { shift: SHIFT_TIMES },
        orderBy: { effectiveFrom: 'desc' },
        ...getPageWindow(query),
      }),
      this.prisma.shiftAssignment.count({ where }),
    ]);
    return Paged.of(assignments.map(toAssignmentDto), total, query);
  }

  /**
   * Gives the employee a shift from today or a later date (Open question 4); a later date on the
   * same day replaces the shift of that date.
   */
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

  /** Only a shift that has not started yet can be deleted; started days keep their shift. */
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

  /** The first shift of a new employee, from their start date, in the transaction that creates them. */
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

  // Read by the Attendance module

  /** The shift of the employee on the day, or null when they have none. */
  async getShiftOn(employeeId: string, day: string): Promise<ShiftTimes | null> {
    const assignment = await this.prisma.shiftAssignment.findFirst({
      where: { employeeId, effectiveFrom: { lte: parseDay(day) } },
      include: { shift: SHIFT_TIMES },
      orderBy: { effectiveFrom: 'desc' },
    });
    return assignment === null ? null : toShiftTimes(assignment.shift);
  }

  /** Employees who work on the day: from their start date to their last working day. */
  async listStaffOn(day: string, filter: StaffFilter): Promise<StaffMember[]> {
    const date = parseDay(day);
    const employees = await this.prisma.employee.findMany({
      where: {
        startDate: { lte: date },
        OR: [{ lastWorkingDay: null }, { lastWorkingDay: { gte: date } }],
        departmentId: filter.departmentId,
        ...(filter.q === undefined
          ? {}
          : {
              AND: [
                {
                  OR: [
                    { fullName: { contains: filter.q, mode: 'insensitive' } },
                    { code: { contains: filter.q, mode: 'insensitive' } },
                  ],
                },
              ],
            }),
      },
      orderBy: { fullName: 'asc' },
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
    return employees.map((employee) => {
      const assignment = employee.shiftAssignments.at(0);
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

  /** The employee's working period and every shift they had. */
  async getStaffHistory(employeeId: string): Promise<StaffHistory> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        startDate: true,
        lastWorkingDay: true,
        shiftAssignments: {
          select: { effectiveFrom: true, shift: SHIFT_TIMES },
          orderBy: { effectiveFrom: 'asc' },
        },
      },
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return {
      startDate: formatDay(employee.startDate),
      lastWorkingDay: employee.lastWorkingDay === null ? null : formatDay(employee.lastWorkingDay),
      assignments: employee.shiftAssignments.map((assignment) => ({
        effectiveFrom: formatDay(assignment.effectiveFrom),
        shift: toShiftTimes(assignment.shift),
      })),
    };
  }

  // Helpers

  /** How many employees are on each shift on the day. */
  private async countEmployeesByShift(day: string): Promise<Map<string, number>> {
    const assignments = await this.prisma.shiftAssignment.findMany({
      where: { effectiveFrom: { lte: parseDay(day) } },
      select: { employeeId: true, shiftId: true, effectiveFrom: true },
      orderBy: { effectiveFrom: 'desc' },
    });
    const byEmployee = new Map<string, typeof assignments>();
    for (const assignment of assignments) {
      byEmployee.set(assignment.employeeId, [
        ...(byEmployee.get(assignment.employeeId) ?? []),
        assignment,
      ]);
    }
    const counts = new Map<string, number>();
    for (const own of byEmployee.values()) {
      const current = pickShiftOn(own, day);
      if (current !== undefined) {
        counts.set(current.shiftId, (counts.get(current.shiftId) ?? 0) + 1);
      }
    }
    return counts;
  }

  private async assignToEmployeesWithoutShift(
    client: DatabaseClient,
    shiftId: string,
    actorAccountId: string | null,
  ): Promise<number> {
    const employees = await client.employee.findMany({
      where: { shiftAssignments: { none: {} } },
      select: { id: true, startDate: true },
    });
    for (const employee of employees) {
      await this.assignFirstShift(client, employee, shiftId, actorAccountId);
    }
    return employees.length;
  }

  /** Like documents: HR sets their own shift only as the only active HR user. */
  private async refuseOwnShift(employeeId: string, actor: CurrentUser): Promise<void> {
    if ((await this.administration.getEmployeeIdOf(actor)) !== employeeId) {
      return;
    }
    if (!(await this.administration.isOnlyActiveHr(actor))) {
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
}
