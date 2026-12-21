import { CalendarDayType } from '@api/modules/administration/working-calendar.queries';

export interface TimeSpan {
  readonly startAt: Date;
  readonly endAt: Date;
}

export interface CheckTimes {
  readonly checkInAt: Date;
  readonly checkOutAt: Date | null;
}

export interface OvertimeTotals {
  readonly weekdayMinutes: number;
  readonly restDayMinutes: number;
  readonly publicHolidayMinutes: number;
}

/** The whole minutes of approved overtime the employee was really there. */
export function getCountedMinutes(approved: TimeSpan, record: CheckTimes | undefined): number {
  if (!record?.checkOutAt) return 0;
  const start = Math.max(approved.startAt.getTime(), record.checkInAt.getTime());
  const end = Math.min(approved.endAt.getTime(), record.checkOutAt.getTime());
  return Math.max(0, Math.floor((end - start) / 60_000));
}

export function sumOvertime(
  days: readonly { readonly type: CalendarDayType; readonly overtimeMinutes: number }[],
): OvertimeTotals {
  const sumOf = (type: CalendarDayType) =>
    days
      .filter((day) => day.type === type)
      .reduce((minutes, day) => minutes + day.overtimeMinutes, 0);
  return {
    weekdayMinutes: sumOf(CalendarDayType.WORKING_DAY),
    restDayMinutes: sumOf(CalendarDayType.REST_DAY),
    publicHolidayMinutes: sumOf(CalendarDayType.DAY_OFF),
  };
}

export function formatHours(minutes: number): string {
  return (minutes / 60).toFixed(2);
}
