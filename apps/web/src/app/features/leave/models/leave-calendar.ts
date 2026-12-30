import { CALENDAR_DAY_TYPES, DAY_HALVES } from '@app/core/api/enums';
import type { components } from '@app/core/api/schema';
import { fromDay } from '@app/core/ui/day-date-adapter';
import { type LeavePeriod, getFirstRequestDay } from './leave';

type Schemas = components['schemas'];

export type CalendarMonth = Schemas['LeaveCalendarMonthDto'];
export type CalendarLeave = Schemas['LeaveCalendarItemDto'];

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
  /** Null for other kinds, and for leave when an employee looks at it. */
  readonly leaveTypeName: string | null;
  readonly color: string;
  /** The days it shows on: leave has none on a day nobody works. */
  readonly dates: readonly string[];
  readonly startDate: string;
  readonly endDate: string;
  readonly departmentId: string | null;
  readonly positionId: string | null;
}

/** What the user can filter by: a leave type, all leave when the types are not known, or birthdays. */
export interface CalendarTag {
  readonly key: string;
  readonly kind: CalendarEventKind;
  readonly leaveTypeName: string | null;
  readonly color: string;
  readonly count: number;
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
  /** The user asked for leave on both halves of it. */
  readonly isRequested: boolean;
  /** The public holiday or make-up working day. */
  readonly namedDay: CalendarEvent | null;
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

export const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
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
        events[events.length - 1] = {
          ...last,
          dates: [...last.dates, day.date],
          endDate: day.date,
        };
      } else {
        events.push({
          id: `${kind} ${day.date}`,
          kind,
          name: day.name,
          leaveTypeName: null,
          color: KIND_COLORS[kind],
          dates: [day.date],
          startDate: day.date,
          endDate: day.date,
          departmentId: null,
          positionId: null,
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
      leaveTypeName: leave.leaveType?.name ?? null,
      color: leave.leaveType?.color ?? KIND_COLORS.LEAVE,
      dates: workingDates.filter((date) => leave.startDate <= date && date <= leave.endDate),
      startDate: leave.startDate,
      endDate: leave.endDate,
      departmentId: leave.departmentId,
      positionId: leave.positionId,
    }))
    .filter(({ dates }) => dates.length > 0)
    .sort((a, b) => b.dates.length - a.dates.length);
}

export function listEvents(month: CalendarMonth): CalendarEvent[] {
  return [
    ...listNamedDayEvents(month.days),
    ...listLeaveEvents(month),
    ...month.birthdays.map(
      ({ date, employeeName, departmentId, positionId }, index): CalendarEvent => ({
        id: `BIRTHDAY ${String(index)}`,
        kind: CALENDAR_EVENT_KINDS.BIRTHDAY,
        name: employeeName,
        leaveTypeName: null,
        color: KIND_COLORS.BIRTHDAY,
        dates: [date],
        startDate: date,
        endDate: date,
        departmentId,
        positionId,
      }),
    ),
  ];
}

function isNamedDay({ kind }: CalendarEvent): boolean {
  return kind === CALENDAR_EVENT_KINDS.DAY_OFF || kind === CALENDAR_EVENT_KINDS.MAKE_UP_DAY;
}

function getTagKey({ kind, leaveTypeName }: Pick<CalendarEvent, 'kind' | 'leaveTypeName'>): string {
  return leaveTypeName === null ? kind : `${kind} ${leaveTypeName}`;
}

/** Holidays and make-up days are of the whole company, so no filter hides them. */
export function filterByUnit(
  events: readonly CalendarEvent[],
  departmentIds: readonly string[],
  positionIds: readonly string[],
): readonly CalendarEvent[] {
  const matches = (ids: readonly string[], id: string | null) =>
    ids.length === 0 || (id !== null && ids.includes(id));
  return events.filter(
    (event) =>
      isNamedDay(event) ||
      (matches(departmentIds, event.departmentId) && matches(positionIds, event.positionId)),
  );
}

export function filterByTags(
  events: readonly CalendarEvent[],
  tags: readonly CalendarTag[],
): readonly CalendarEvent[] {
  const keys = new Set(tags.map(({ key }) => key));
  return keys.size === 0
    ? events
    : events.filter((event) => isNamedDay(event) || keys.has(getTagKey(event)));
}

/** Leave first, the most used type at the top. A picked tag stays when the month has none of it. */
export function listTags(
  events: readonly CalendarEvent[],
  picked: readonly CalendarTag[],
): readonly CalendarTag[] {
  const tags = new Map(picked.map((tag) => [tag.key, { ...tag, count: 0 }]));
  for (const event of events) {
    if (isNamedDay(event)) continue;
    const key = getTagKey(event);
    const { kind, leaveTypeName, color } = event;
    tags.set(key, { key, kind, leaveTypeName, color, count: (tags.get(key)?.count ?? 0) + 1 });
  }
  const getRank = ({ kind }: CalendarTag) => (kind === CALENDAR_EVENT_KINDS.LEAVE ? 0 : 1);
  return [...tags.values()].sort(
    (a, b) => getRank(a) - getRank(b) || b.count - a.count || a.key.localeCompare(b.key, 'vi'),
  );
}

export function getWeekday(date: string): (typeof WEEKDAYS)[number] {
  return WEEKDAYS[(fromDay(date).getDay() + 6) % DAYS_PER_WEEK];
}

/**
 * Which working day of a leave a date is. Null for a leave of one day, and for one that goes past
 * the days on the calendar, because the working days out there are not known.
 */
export function findLeaveProgress(
  { dates, startDate, endDate }: CalendarEvent,
  date: string,
  firstDate: string,
  lastDate: string,
): { readonly position: number; readonly total: number } | null {
  if (dates.length < 2 || startDate < firstDate || endDate > lastDate) return null;
  return { position: dates.indexOf(date) + 1, total: dates.length };
}

export type RequestObstacle = 'notWorkingDay' | 'tooLate' | 'alreadyRequested';

/** Why leave cannot start on a day, or null when it can. */
export function findRequestObstacle(
  { isWorkingDay, isRequested, date }: CalendarCell,
  today: string,
): RequestObstacle | null {
  if (!isWorkingDay) return 'notWorkingDay';
  if (date < getFirstRequestDay(today)) return 'tooLate';
  return isRequested ? 'alreadyRequested' : null;
}

/** The two halves may come from two requests. */
function isFullyRequested(date: string, ownLeave: readonly LeavePeriod[]): boolean {
  const onDate = ownLeave.filter(({ startDate, endDate }) => startDate <= date && date <= endDate);
  return (
    onDate.some(
      ({ startDate, startHalf }) => startDate < date || startHalf === DAY_HALVES.MORNING,
    ) && onDate.some(({ endDate, endHalf }) => date < endDate || endHalf === DAY_HALVES.AFTERNOON)
  );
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

export function buildWeeks(
  month: CalendarMonth,
  events: readonly CalendarEvent[],
  ownLeave: readonly LeavePeriod[],
): readonly CalendarWeek[] {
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
        isRequested: isFullyRequested(date, ownLeave),
        namedDay: events.find((event) => isNamedDay(event) && event.dates.includes(date)) ?? null,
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
