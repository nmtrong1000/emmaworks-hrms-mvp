import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import type { DatabaseClient } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { isWeekend, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import {
  AuditAction,
  AuditEntityType,
  WorkingCalendarEntryType,
} from '@api/generated/prisma/enums';
import { AdministrationErrorCode } from './administration.errors';
import type {
  SaveWorkingCalendarEntryDto,
  WorkingCalendarEntryDto,
} from './dto/working-calendar-entry.dto';
import { AdministrationQueries } from './administration.queries';
import { toWorkingCalendarEntryDto, buildOverlapFilter } from './working-calendar.queries';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';

/** The audit log fields; `entryType`, as `type` is the document type there. */
function toSnapshot(entry: SaveWorkingCalendarEntryDto | WorkingCalendarEntryDto) {
  return {
    name: entry.name,
    entryType: entry.type,
    startDate: entry.startDate,
    endDate: entry.endDate,
  };
}

function toData(input: SaveWorkingCalendarEntryDto) {
  return {
    name: input.name,
    type: input.type,
    startDate: parseDay(input.startDate),
    endDate: parseDay(input.endDate),
  };
}

function checkDates(input: SaveWorkingCalendarEntryDto): void {
  if (input.endDate < input.startDate) {
    throw new BusinessException(
      AdministrationErrorCode.CALENDAR_ENTRY_ENDS_BEFORE_START,
      'The end date is before the start date',
    );
  }
  if (
    input.type === WorkingCalendarEntryType.WORKING_DAY &&
    (input.endDate !== input.startDate || !isWeekend(input.startDate))
  ) {
    throw new BusinessException(
      AdministrationErrorCode.WORKING_DAY_NOT_WEEKEND,
      'A make-up working day is one Saturday or Sunday',
    );
  }
}

@Injectable()
export class WorkingCalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administrationQueries: AdministrationQueries,
  ) {}

  async create(
    input: SaveWorkingCalendarEntryDto,
    actor: CurrentUser,
  ): Promise<WorkingCalendarEntryDto> {
    checkDates(input);
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    return this.prisma.$transaction(async (client) => {
      await this.refuseOverlap(client, input, null);
      const created = await client.workingCalendarEntry.create({ data: toData(input) });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.CREATE,
        entityType: AuditEntityType.WORKING_CALENDAR_ENTRY,
        entityId: created.id,
        changes: listChanges(null, toSnapshot(input)),
      });
      return toWorkingCalendarEntryDto(created);
    });
  }

  /** Days in the past may change too: their attendance is counted again. */
  async update(
    id: string,
    input: SaveWorkingCalendarEntryDto,
    actor: CurrentUser,
  ): Promise<WorkingCalendarEntryDto> {
    checkDates(input);
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    return this.prisma.$transaction(async (client) => {
      const before = await client.workingCalendarEntry.findUnique({ where: { id } });
      if (before === null) {
        throw new NotFoundException('No such working calendar entry');
      }
      await this.refuseOverlap(client, input, id);
      const updated = await client.workingCalendarEntry.update({
        where: { id },
        data: toData(input),
      });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.WORKING_CALENDAR_ENTRY,
        entityId: id,
        changes: listChanges(toSnapshot(toWorkingCalendarEntryDto(before)), toSnapshot(input)),
      });
      return toWorkingCalendarEntryDto(updated);
    });
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    await this.prisma.$transaction(async (client) => {
      const entry = await client.workingCalendarEntry.findUnique({ where: { id } });
      if (entry === null) {
        throw new NotFoundException('No such working calendar entry');
      }
      await client.workingCalendarEntry.delete({ where: { id } });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.DELETE,
        entityType: AuditEntityType.WORKING_CALENDAR_ENTRY,
        entityId: id,
        changes: listChanges(toSnapshot(toWorkingCalendarEntryDto(entry)), null),
      });
    });
  }

  private async refuseOverlap(
    client: DatabaseClient,
    input: SaveWorkingCalendarEntryDto,
    ownId: string | null,
  ): Promise<void> {
    // One calendar change at a time, so two cannot both pass the overlap check.
    await takeLock(client, LockArea.WORKING_CALENDAR);
    const other = await client.workingCalendarEntry.findFirst({
      where: {
        ...buildOverlapFilter(input.startDate, input.endDate),
        ...(ownId === null ? {} : { id: { not: ownId } }),
      },
    });
    if (other !== null) {
      throw new BusinessException(
        AdministrationErrorCode.CALENDAR_ENTRY_OVERLAP,
        'The dates overlap another working calendar entry',
      );
    }
  }
}
