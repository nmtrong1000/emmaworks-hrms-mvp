import { CALENDAR_DAY_TYPES } from '@app/core/api/enums';
import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type CalendarMonth = Schemas['LeaveCalendarMonthDto'];
export type CalendarLeave = Schemas['LeaveCalendarItemDto'];
export type CalendarLeaveType = Schemas['LeaveCalendarTypeDto'];

export const CALENDAR_EVENT_KINDS = {
  LEAVE: 'LEAVE',
  DAY_OFF: 'DAY_OFF',
  MAKE_UP_DAY: 'MAKE_UP_DAY',
  BIRTHDAY: 'BIRTHDAY',
} as const;
export type CalendarEventKind = keyof typeof CALENDAR_EVENT_KINDS;

export interface CalendarEvent {
  readonly id: string;
  readonly kind: CalendarEventKind;
  readonly name: string;
  readonly color: string;
  readonly dates: readonly string[];
}

export interface CalendarBar {
  readonly event: CalendarEvent;
  readonly firstColumn: number;
  readonly lastColumn: number;
  readonly row: number;
}

export interface CalendarCell {
  readonly date: string;
  readonly inMonth: boolean;
  readonly isWorkingDay: boolean;
  readonly events: readonly CalendarEvent[];
  readonly hiddenCount: number;
}

export interface CalendarWeek {
  readonly cells: readonly CalendarCell[];
  readonly bars: readonly CalendarBar[];
}

export const KIND_COLORS = {
  LEAVE: '#0b6bcb',
  DAY_OFF: '#c62828',
  MAKE_UP_DAY: '#8a6d00',
  BIRTHDAY: '#4355b9',
} as const satisfies Record<CalendarEventKind, string>;

const DAYS_PER_WEEK = 7;
const VISIBLE_EVENTS = 2;

function listNamedDayEvents(days: CalendarMonth['days']): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  let previousDate: string | null = null;
  for (const day of days) {
    if (day.name !== null) {
      const kind =
        day.type === CALENDAR_DAY_TYPES.DAY_OFF
          ? CALENDAR_EVENT_KINDS.DAY_OFF
          : CALENDAR_EVENT_KINDS.MAKE_UP_DAY;
      const last = events.at(-1);
      if (last?.kind === kind && last.name === day.name && last.dates.at(-1) === previousDate) {
        events[events.length - 1] = { ...last, dates: [...last.dates, day.date] };
      } else {
        events.push({
          id: `${kind} ${day.date}`,
          kind,
          name: day.name,
          color: KIND_COLORS[kind],
          dates: [day.date],
        });
      }
    }
    previousDate = day.date;
  }
  return events;
}

function listLeaveEvents(month: CalendarMonth): CalendarEvent[] {
  const workingDates = month.days
    .filter(({ type }) => type === CALENDAR_DAY_TYPES.WORKING_DAY)
    .map(({ date }) => date);
  return month.leaves
    .map((leave): CalendarEvent => ({
      id: leave.leaveRequestId,
      kind: CALENDAR_EVENT_KINDS.LEAVE,
      name: leave.employeeName,
      color: leave.leaveType?.color ?? KIND_COLORS.LEAVE,
      dates: workingDates.filter((date) => leave.startDate <= date && date <= leave.endDate),
    }))
    .sort((a, b) => b.dates.length - a.dates.length);
}

function listEvents(month: CalendarMonth): CalendarEvent[] {
  return [
    ...listNamedDayEvents(month.days),
    ...listLeaveEvents(month),
    ...month.birthdays.map(({ date, employeeName }, index): CalendarEvent => ({
      id: `BIRTHDAY ${String(index)}`,
      kind: CALENDAR_EVENT_KINDS.BIRTHDAY,
      name: employeeName,
      color: KIND_COLORS.BIRTHDAY,
      dates: [date],
    })),
  ];
}

function cutIntoColumns(event: CalendarEvent, dates: readonly string[]): [number, number][] {
  const runs: [number, number][] = [];
  dates.forEach((date, index) => {
    if (!event.dates.includes(date)) return;
    const column = index + 1;
    const last = runs.at(-1);
    if (last?.[1] === column - 1) {
      last[1] = column;
    } else {
      runs.push([column, column]);
    }
  });
  return runs;
}

function placeBars(events: readonly CalendarEvent[], dates: readonly string[]): CalendarBar[] {
  const bars: CalendarBar[] = [];
  for (const event of events) {
    for (const [firstColumn, lastColumn] of cutIntoColumns(event, dates)) {
      let row = 1;
      while (
        bars.some(
          (bar) =>
            bar.row === row && bar.firstColumn <= lastColumn && firstColumn <= bar.lastColumn,
        )
      ) {
        row += 1;
      }
      bars.push({ event, firstColumn, lastColumn, row });
    }
  }
  return bars;
}

export function buildWeeks(month: CalendarMonth): readonly CalendarWeek[] {
  const events = listEvents(month);
  const weeks: CalendarWeek[] = [];
  for (let start = 0; start < month.days.length; start += DAYS_PER_WEEK) {
    const days = month.days.slice(start, start + DAYS_PER_WEEK);
    const bars = placeBars(
      events,
      days.map(({ date }) => date),
    );
    weeks.push({
      cells: days.map(({ date, type }, index) => ({
        date,
        inMonth: date.startsWith(month.month),
        isWorkingDay: type === CALENDAR_DAY_TYPES.WORKING_DAY,
        events: events.filter((event) => event.dates.includes(date)),
        hiddenCount: bars.filter(
          (bar) =>
            bar.row > VISIBLE_EVENTS && bar.firstColumn <= index + 1 && index + 1 <= bar.lastColumn,
        ).length,
      })),
      bars: bars.filter(({ row }) => row <= VISIBLE_EVENTS),
    });
  }
  return weeks;
}

/** Types no longer in use stay in the list while the month still has leave of them. */
export function listLegendTypes(
  activeTypes: readonly CalendarLeaveType[],
  month: CalendarMonth | null,
): readonly CalendarLeaveType[] {
  const types = new Map(activeTypes.map((type) => [type.name, type]));
  for (const { leaveType } of month?.leaves ?? []) {
    if (leaveType !== null) types.set(leaveType.name, leaveType);
  }
  return [...types.values()];
}
