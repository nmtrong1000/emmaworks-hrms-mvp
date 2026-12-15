import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import type { DatabaseClient } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  formatDay,
  getLastDayOfMonth,
  isWeekend,
  listDays,
  parseDay,
} from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type DateRangeListQueryDto, Paged, getPageWindow } from '@api/common/http/paged';
import type { Prisma, WorkingCalendarEntry } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  WorkingCalendarEntryType,
} from '@api/generated/prisma/enums';
import { AdministrationErrorCode } from './administration.errors';
import { AdministrationService } from './administration.service';
import type {
  CalendarMonthDto,
  SaveWorkingCalendarEntryDto,
  WorkingCalendarEntryDto,
} from './dto/working-calendar-entry.dto';

/** What a day is in the working calendar. */
export const CalendarDayType = {
  /** Monday to Friday, or a make-up working day. */
  WORKING_DAY: 'WORKING_DAY',
  /** Saturday or Sunday. */
  REST_DAY: 'REST_DAY',
  /** A day in a public holiday or day-off entry. */
  DAY_OFF: 'DAY_OFF',
} as const;
export type CalendarDayType = (typeof CalendarDayType)[keyof typeof CalendarDayType];

export interface CalendarDay {
  readonly date: string;
  readonly type: CalendarDayType;
  /** Name of the entry that sets the day, such as "Tết Nguyên đán"; null for a normal day. */
  readonly name: string | null;
}

// Serializes changes to the calendar, so two requests cannot both pass the overlap check.
const CALENDAR_LOCK_KEY = 5_010_001;

function toWorkingCalendarEntryDto(entry: WorkingCalendarEntry): WorkingCalendarEntryDto {
  return {
    id: entry.id,
    name: entry.name,
    type: entry.type,
    startDate: formatDay(entry.startDate),
    endDate: formatDay(entry.endDate),
  };
}

/** The audit log fields; `entryType`, as `type` is the document type there. */
function toSnapshot(entry: SaveWorkingCalendarEntryDto | WorkingCalendarEntryDto) {
  return {
    name: entry.name,
    entryType: entry.type,
    startDate: entry.startDate,
    endDate: entry.endDate,
  };
}

/** Entries that share at least one day with `from` to `to`. */
function overlapping(from: string, to: string): Prisma.WorkingCalendarEntryWhereInput {
  return { startDate: { lte: parseDay(to) }, endDate: { gte: parseDay(from) } };
}

function toData(input: SaveWorkingCalendarEntryDto) {
  return {
    name: input.name,
    type: input.type,
    startDate: parseDay(input.startDate),
    endDate: parseDay(input.endDate),
  };
}

/** An entry does not end before it starts; a make-up working day is one Saturday or Sunday. */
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

/**
 * Public holidays and make-up working days: Admin keeps them, other modules ask
 * which days are working days.
 */
@Injectable()
export class WorkingCalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
  ) {}

  async list(query: DateRangeListQueryDto): Promise<Paged<WorkingCalendarEntryDto>> {
    const where = overlapping(query.from ?? '0001-01-01', query.to ?? '9999-12-31');
    const [entries, total] = await Promise.all([
      this.prisma.workingCalendarEntry.findMany({
        where,
        orderBy: { startDate: 'asc' },
        ...getPageWindow(query),
      }),
      this.prisma.workingCalendarEntry.count({ where }),
    ]);
    return Paged.of(entries.map(toWorkingCalendarEntryDto), total, query);
  }

  async create(
    input: SaveWorkingCalendarEntryDto,
    actor: CurrentUser,
  ): Promise<WorkingCalendarEntryDto> {
    checkDates(input);
    const actorAccountId = await this.administration.getActorAccountId(actor);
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

  /** Days in the past may change too: their attendance is counted again (Open question 10). */
  async update(
    id: string,
    input: SaveWorkingCalendarEntryDto,
    actor: CurrentUser,
  ): Promise<WorkingCalendarEntryDto> {
    checkDates(input);
    const actorAccountId = await this.administration.getActorAccountId(actor);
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
    const actorAccountId = await this.administration.getActorAccountId(actor);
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

  /**
   * Every day from `from` to `to` with its type: Monday to Friday is a working day,
   * except in a DAY_OFF entry; a WORKING_DAY entry makes its weekend day a working day.
   */
  async getDays(from: string, to: string): Promise<CalendarDay[]> {
    const entries = await this.prisma.workingCalendarEntry.findMany({
      where: overlapping(from, to),
    });
    return listDays(from, to).map((date) => {
      const entry = entries.find(
        (candidate) =>
          formatDay(candidate.startDate) <= date && date <= formatDay(candidate.endDate),
      );
      if (entry?.type === WorkingCalendarEntryType.WORKING_DAY) {
        return { date, type: CalendarDayType.WORKING_DAY, name: entry.name };
      }
      if (entry?.type === WorkingCalendarEntryType.DAY_OFF) {
        return { date, type: CalendarDayType.DAY_OFF, name: entry.name };
      }
      return {
        date,
        type: isWeekend(date) ? CalendarDayType.REST_DAY : CalendarDayType.WORKING_DAY,
        name: null,
      };
    });
  }

  /** The days of a `YYYY-MM` month, for the date pickers of staff. */
  async getMonth(month: string): Promise<CalendarMonthDto> {
    const days = await this.getDays(`${month}-01`, getLastDayOfMonth(month));
    return {
      month,
      days: days.map((day) => ({
        date: day.date,
        working: day.type === CalendarDayType.WORKING_DAY,
      })),
    };
  }

  private async refuseOverlap(
    client: DatabaseClient,
    input: SaveWorkingCalendarEntryDto,
    ownId: string | null,
  ): Promise<void> {
    await client.$executeRaw`SELECT pg_advisory_xact_lock(${CALENDAR_LOCK_KEY})`;
    const other = await client.workingCalendarEntry.findFirst({
      where: {
        ...overlapping(input.startDate, input.endDate),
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
