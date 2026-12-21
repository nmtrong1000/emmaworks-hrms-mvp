import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { rethrowConflict } from '@api/common/database/prisma-errors';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, getToday, parseDay } from '@api/common/datetime/date';
import { toMinutes, toTimeOfDay } from '@api/common/datetime/time';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortReaders, sortItems } from '@api/common/http/list-query';
import { Paged } from '@api/common/http/paged';
import { Prisma, type Shift } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { AdministrationErrorCode } from './administration.errors';
import { AdministrationService } from './administration.service';
import type { ListShiftsQueryDto, SaveShiftDto, ShiftDto, ShiftSortField } from './dto/shift.dto';

const SORT_READERS: SortReaders<ShiftSortField, ShiftDto> = {
  name: ({ name }) => name,
  startTime: ({ startTime }) => startTime,
  employeeCount: ({ employeeCount }) => employeeCount,
};

function toShiftDto(shift: Shift, employeeCount: number): ShiftDto {
  return {
    id: shift.id,
    name: shift.name,
    startTime: toTimeOfDay(shift.startMinute),
    endTime: toTimeOfDay(shift.endMinute),
    employeeCount,
  };
}

function toShiftSnapshot(shift: Pick<SaveShiftDto, 'name' | 'startTime' | 'endTime'>) {
  return { name: shift.name, startTime: shift.startTime, endTime: shift.endTime };
}

function pickShiftOn<T extends { effectiveFrom: Date }>(
  assignments: readonly T[],
  day: string,
): T | undefined {
  return assignments.find((assignment) => formatDay(assignment.effectiveFrom) <= day);
}

function checkTimes(input: SaveShiftDto): void {
  if (toMinutes(input.endTime) <= toMinutes(input.startTime)) {
    throw new BusinessException(
      AdministrationErrorCode.SHIFT_ENDS_BEFORE_START,
      'A shift ends after it starts, on the same day',
    );
  }
}

@Injectable()
export class ShiftService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
  ) {}

  /** Sorted in memory: the number of employees is worked out, and a company has few shifts. */
  async list(query: ListShiftsQueryDto): Promise<Paged<ShiftDto>> {
    const where: Prisma.ShiftWhereInput =
      query.q === undefined
        ? {}
        : { id: { in: await findIdsByText(this.prisma, 'shifts', ['name'], query.q) } };
    const [shifts, counts] = await Promise.all([
      this.prisma.shift.findMany({ where, orderBy: { name: 'asc' } }),
      this.countEmployeesByShift(getToday(new Date())),
    ]);
    const items = shifts.map((shift) => toShiftDto(shift, counts.get(shift.id) ?? 0));
    return Paged.slice(sortItems(items, query.sort, SORT_READERS), query);
  }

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
        return toShiftDto(created, 0);
      })
      .catch(rethrowConflict('A shift with this name exists'));
  }

  /** Past days keep the times they had: attendance records copy them. */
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
          AdministrationErrorCode.SHIFT_IN_USE,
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
}
