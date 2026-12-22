import { Injectable, NotFoundException } from '@nestjs/common';
import { canEdit, isSelfApproval } from '@api/common/auth/approver';
import { findAccountId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  type AuditEntryInput,
  AuditLogService,
  type DatabaseClient,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { isForeignKeyViolation } from '@api/common/database/prisma-errors';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { Prisma, ShiftAssignment } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, EmployeeStatus } from '@api/generated/prisma/enums';
import type { AssignShiftDto, ShiftAssignmentDto } from './dto/shift-assignment.dto';
import { EmployeesErrorCode } from './employees.errors';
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

export function refusePastShiftDate(effectiveFrom: string): void {
  if (effectiveFrom < getToday(new Date())) {
    throw new BusinessException(
      EmployeesErrorCode.SHIFT_DATE_IN_PAST,
      'A new shift starts today or later',
    );
  }
}

/** The shift of each employee from a date, and the staff lists the Attendance module reads. */

@Injectable()
export class ShiftAssignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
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
    await this.refuseNotEditable(employeeId, actor);
    refusePastShiftDate(input.effectiveFrom);
    const actorAccountId = await findAccountId(this.prisma, actor);
    const saved = await this.prisma
      .$transaction((client) => this.saveAssignment(client, employeeId, input, actorAccountId))
      .catch((error: unknown) => {
        if (isForeignKeyViolation(error)) {
          throw new NotFoundException('No such shift');
        }
        throw error;
      });
    return this.shiftAssignmentQueries.get(saved.id);
  }

  async saveAssignment(
    client: Prisma.TransactionClient,
    employeeId: string,
    input: AssignShiftDto,
    actorAccountId: string | null,
  ): Promise<ShiftAssignment> {
    const effectiveFrom = parseDay(input.effectiveFrom);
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
  }

  async deleteAssignment(
    employeeId: string,
    assignmentId: string,
    actor: CurrentUser,
  ): Promise<void> {
    await this.refuseNotEditable(employeeId, actor);
    const actorAccountId = await findAccountId(this.prisma, actor);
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

  private async refuseNotEditable(employeeId: string, actor: CurrentUser): Promise<void> {
    const approver = await getApprover(this.prisma, actor);
    if (!canEdit(approver, employeeId)) {
      throw new BusinessException(
        isSelfApproval(approver, employeeId)
          ? EmployeesErrorCode.OWN_PROFILE
          : EmployeesErrorCode.NOT_EDITABLE,
        'The data of this person is not changed directly by you',
      );
    }
  }
}
