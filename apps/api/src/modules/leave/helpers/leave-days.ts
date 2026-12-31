import { addDays } from '@api/common/datetime/date';
import { LeaveDayPart, type LeavePeriod, getDayPart } from '@api/common/datetime/leave-period';

/**
 * Code counts whole half days, so sums never round; the API and the database carry days with one
 * decimal: "16.5".
 */

export const HALF_DAYS_PATTERN = /^\d{1,2}(\.[05])?$/;

export function toHalfDays(days: string | number | { toString(): string }): number {
  return Math.round(Number(days.toString()) * 2);
}

export function isValidPeriod(period: LeavePeriod): boolean {
  if (period.endDate !== period.startDate) {
    return period.endDate > period.startDate;
  }
  return !(period.startHalf === 'AFTERNOON' && period.endHalf === 'MORNING');
}

export function countHalfDays(period: LeavePeriod, workingDates: ReadonlySet<string>): number {
  let halfDays = 0;
  for (const date of workingDates) {
    const part = getDayPart(period, date);
    if (part !== null) {
      halfDays += part === LeaveDayPart.FULL_DAY ? 2 : 1;
    }
  }
  return halfDays;
}

/** The first day of last month: the earliest a request can start. */
export function getFirstRequestDay(today: string): string {
  const lastDayOfLastMonth = addDays(`${today.slice(0, 7)}-01`, -1);
  return `${lastDayOfLastMonth.slice(0, 7)}-01`;
}
