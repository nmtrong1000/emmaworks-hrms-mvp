import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { isForeignKeyViolation, isUniqueViolation } from '@api/common/database/prisma-errors';
import { toMinutes } from '@api/common/datetime/time';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { AdministrationErrorCode } from './administration.errors';
import type { SaveShiftDto, ShiftDto } from './dto/shift.dto';
import { AdministrationQueries } from './administration.queries';
import { ShiftQueries, toShiftDto } from './shift.queries';

function toShiftSnapshot(shift: Pick<SaveShiftDto, 'name' | 'startTime' | 'endTime'>) {
  return { name: shift.name, startTime: shift.startTime, endTime: shift.endTime };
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
    private readonly administrationQueries: AdministrationQueries,
    private readonly shiftQueries: ShiftQueries,
  ) {}

  async create(input: SaveShiftDto, actor: CurrentUser): Promise<ShiftDto> {
    checkTimes(input);
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    try {
      return await this.prisma.$transaction(async (client) => {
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
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A shift with this name exists');
      }
      throw error;
    }
  }

  /** Past days keep the times they had: attendance records copy them. */
  async update(id: string, input: SaveShiftDto, actor: CurrentUser): Promise<ShiftDto> {
    checkTimes(input);
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    try {
      await this.prisma.$transaction(async (client) => {
        const before = await client.shift.findUnique({ where: { id } });
        if (before === null) {
          throw new NotFoundException('No such shift');
        }
        await client.shift.update({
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
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A shift with this name exists');
      }
      throw error;
    }
    return this.shiftQueries.get(id);
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    try {
      await this.prisma.$transaction(async (client) => {
        const shift = await client.shift.findUnique({ where: { id } });
        if (shift === null) {
          throw new NotFoundException('No such shift');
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
    } catch (error) {
      // The database refuses to delete a row that others still point to.
      if (isForeignKeyViolation(error)) {
        throw new BusinessException(
          AdministrationErrorCode.SHIFT_IN_USE,
          'Employees have or had the shift',
        );
      }
      throw error;
    }
  }
}
