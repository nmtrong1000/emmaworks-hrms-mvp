import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  type AuditEntryInput,
  AuditLogService,
  type DatabaseClient,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, EmployeeStatus } from '@api/generated/prisma/enums';
import { canApprove } from '@api/modules/administration/administration.queries';
import type { AssignShiftDto, ShiftAssignmentDto } from './dto/shift-assignment.dto';
import { EmployeesErrorCode } from './employees.errors';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { ShiftAssignmentQueries } from './shift-assignment.queries';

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
    private readonly administrationQueries: AdministrationQueries,
    private readonly shiftAssignmentQueries: ShiftAssignmentQueries,
  ) {}

  /** A second assignment on the same date replaces the first. */
  async assign(
    employeeId: string,
    input: AssignShiftDto,
    actor: CurrentUser,
  ): Promise<ShiftAssignmentDto> {
    const employee = await this.shiftAssignmentQueries.findEmployee(employeeId);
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
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    const effectiveFrom = parseDay(input.effectiveFrom);
    const saved = await this.prisma
      .$transaction(async (client) => {
        const existing = await client.shiftAssignment.findUnique({
          where: { employeeId_effectiveFrom: { employeeId, effectiveFrom } },
        });
        const saved = await client.shiftAssignment.upsert({
          where: { employeeId_effectiveFrom: { employeeId, effectiveFrom } },
          create: { employeeId, shiftId: input.shiftId, effectiveFrom },
          update: { shiftId: input.shiftId },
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
        return saved;
      })
      .catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
          throw new NotFoundException('No such shift');
        }
        throw error;
      });
    return this.shiftAssignmentQueries.get(saved.id);
  }

  async deleteAssignment(
    employeeId: string,
    assignmentId: string,
    actor: CurrentUser,
  ): Promise<void> {
    await this.refuseOwnShift(employeeId, actor);
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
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

  private async refuseOwnShift(employeeId: string, actor: CurrentUser): Promise<void> {
    if (!canApprove(await this.administrationQueries.getApprover(actor), employeeId)) {
      throw new BusinessException(
        EmployeesErrorCode.OWN_PROFILE,
        'Another active HR user sets your shift',
      );
    }
  }
}
