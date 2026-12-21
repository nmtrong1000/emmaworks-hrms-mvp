import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  formatDay,
  getLastDayOfMonth,
  isWeekend,
  listDays,
  parseDay,
} from '@api/common/datetime/date';
import { type SortReaders, sortItems } from '@api/common/http/list-query';
import { Paged } from '@api/common/http/paged';
import { findIdsByText } from '@api/common/database/text-search';
import type { Prisma, WorkingCalendarEntry } from '@api/generated/prisma/client';
import { WorkingCalendarEntryType } from '@api/generated/prisma/enums';
import type {
  CalendarMonthDto,
  ListWorkingCalendarEntriesQueryDto,
  WorkingCalendarEntryDto,
  WorkingCalendarSortField,
} from './dto/working-calendar-entry.dto';

export const CalendarDayType = {
  WORKING_DAY: 'WORKING_DAY',
  REST_DAY: 'REST_DAY',
  DAY_OFF: 'DAY_OFF',
} as const;
export type CalendarDayType = (typeof CalendarDayType)[keyof typeof CalendarDayType];

export interface CalendarDay {
  readonly date: string;
  readonly type: CalendarDayType;
  readonly name: string | null;
}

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

export function buildOverlapFilter(
  from: string,
  to: string,
): Prisma.WorkingCalendarEntryWhereInput {
  return { startDate: { lte: parseDay(to) }, endDate: { gte: parseDay(from) } };
}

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

  async getDays(from: string, to: string): Promise<CalendarDay[]> {
    const entries = await this.prisma.workingCalendarEntry.findMany({
      where: buildOverlapFilter(from, to),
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
}
