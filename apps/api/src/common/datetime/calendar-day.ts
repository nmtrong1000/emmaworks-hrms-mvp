import type { WorkingCalendarEntry } from '@api/generated/prisma/client';
import { WorkingCalendarEntryType } from '@api/generated/prisma/enums';
import { formatDay, isWeekend, listDays, parseDay } from './date';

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

/** The `where` of the rows with a start and an end date that share a day with the period. */
export function buildOverlapFilter(from: string, to: string) {
  return { startDate: { lte: parseDay(to) }, endDate: { gte: parseDay(from) } };
}

/** The entries are those of the working calendar that overlap the period. */
export function toCalendarDays(
  entries: readonly Pick<WorkingCalendarEntry, 'name' | 'type' | 'startDate' | 'endDate'>[],
  from: string,
  to: string,
): CalendarDay[] {
  return listDays(from, to).map((date) => {
    const entry = entries.find(
      (candidate) => formatDay(candidate.startDate) <= date && date <= formatDay(candidate.endDate),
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
