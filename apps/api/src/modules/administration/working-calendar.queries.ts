import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  CalendarDayType,
  buildOverlapFilter,
  toCalendarDays,
} from '@api/common/datetime/calendar-day';
import { formatDay, getLastDayOfMonth, listDays } from '@api/common/datetime/date';
import { type SortReaders, sortItems } from '@api/common/http/list-query';
import { Paged } from '@api/common/http/paged';
import { findIdsByText } from '@api/common/database/text-search';
import type { WorkingCalendarEntry } from '@api/generated/prisma/client';
import { WorkingCalendarEntryType } from '@api/generated/prisma/enums';
import type {
  CalendarMonthDto,
  ListWorkingCalendarEntriesQueryDto,
  WorkingCalendarEntryDto,
  WorkingCalendarSortField,
} from './dto/working-calendar-entry.dto';

export function toWorkingCalendarEntryDto(entry: WorkingCalendarEntry): WorkingCalendarEntryDto {
  return {
    id: entry.id,
    name: entry.name,
    type: entry.type,
    startDate: formatDay(entry.startDate),
    endDate: formatDay(entry.endDate),
  };
}

const SORT_READERS: SortReaders<WorkingCalendarSortField, WorkingCalendarEntryDto> = {
  name: ({ name }) => name,
  type: ({ type }) => Object.values(WorkingCalendarEntryType).indexOf(type),
  startDate: ({ startDate }) => startDate,
  days: ({ startDate, endDate }) => listDays(startDate, endDate).length,
};

@Injectable()
export class WorkingCalendarQueries {
  constructor(private readonly prisma: PrismaService) {}

  /** Sorted in memory: the number of days is worked out, and a year has few entries. */
  async list(query: ListWorkingCalendarEntriesQueryDto): Promise<Paged<WorkingCalendarEntryDto>> {
    const entries = await this.prisma.workingCalendarEntry.findMany({
      where: {
        ...buildOverlapFilter(query.from ?? '0001-01-01', query.to ?? '9999-12-31'),
        type: { in: query.type },
        id:
          query.q === undefined
            ? undefined
            : {
                in: await findIdsByText(this.prisma, 'working_calendar_entries', ['name'], query.q),
              },
      },
      orderBy: { startDate: 'asc' },
    });
    return Paged.slice(
      sortItems(entries.map(toWorkingCalendarEntryDto), query.sort, SORT_READERS),
      query,
    );
  }

  async isWorkingDay(day: string): Promise<boolean> {
    const entries = await this.prisma.workingCalendarEntry.findMany({
      where: buildOverlapFilter(day, day),
    });
    return toCalendarDays(entries, day, day)[0].type === CalendarDayType.WORKING_DAY;
  }

  async getMonth(month: string): Promise<CalendarMonthDto> {
    const from = `${month}-01`;
    const to = getLastDayOfMonth(month);
    const entries = await this.prisma.workingCalendarEntry.findMany({
      where: buildOverlapFilter(from, to),
    });
    return {
      month,
      days: toCalendarDays(entries, from, to).map((day) => ({
        date: day.date,
        working: day.type === CalendarDayType.WORKING_DAY,
      })),
    };
  }
}
