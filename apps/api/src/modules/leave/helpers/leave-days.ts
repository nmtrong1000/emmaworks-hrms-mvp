import type { DayHalf } from '@api/generated/prisma/enums';

/**
 * Leave is counted in half days. Code counts whole half days, so sums never round; the API and
 * the database carry days as decimals with one place: "16.5".
 */

/** Days in half-day steps, as a string: "3", "0.5", "16.5". */
export const HALF_DAYS_PATTERN = /^\d{1,2}(\.[05])?$/;

/** Days as a string or decimal ("16.5") → half days (33). */
export function toHalfDays(days: string | number | { toString(): string }): number {
  return Math.round(Number(days.toString()) * 2);
}

/** Half days (33) → days as the API writes them ("16.5"); "0" for zero. */
export function formatHalfDays(halfDays: number): string {
  const days = halfDays / 2;
  return Number.isInteger(days) ? String(days) : days.toFixed(1);
}

/** The dates and halves of a request. A full day is MORNING to AFTERNOON. */
export interface LeavePeriod {
  /** `YYYY-MM-DD`. */
  readonly startDate: string;
  readonly startHalf: DayHalf;
  readonly endDate: string;
  readonly endHalf: DayHalf;
}

/** Which part of a day a request covers. */
export const LeaveDayPart = {
  FULL_DAY: 'FULL_DAY',
  MORNING: 'MORNING',
  AFTERNOON: 'AFTERNOON',
} as const;
export type LeaveDayPart = (typeof LeaveDayPart)[keyof typeof LeaveDayPart];

/** The period ends after it starts; a one-day period does not run from afternoon to morning. */
export function isValidPeriod(period: LeavePeriod): boolean {
  if (period.endDate !== period.startDate) {
    return period.endDate > period.startDate;
  }
  return !(period.startHalf === 'AFTERNOON' && period.endHalf === 'MORNING');
}

/** The part of `date` the period covers; null outside it. */
export function getDayPart(period: LeavePeriod, date: string): LeaveDayPart | null {
  if (date < period.startDate || date > period.endDate) {
    return null;
  }
  const fromAfternoon = date === period.startDate && period.startHalf === 'AFTERNOON';
  const untilMorning = date === period.endDate && period.endHalf === 'MORNING';
  if (fromAfternoon) {
    return LeaveDayPart.AFTERNOON;
  }
  return untilMorning ? LeaveDayPart.MORNING : LeaveDayPart.FULL_DAY;
}

/** Half days of the period on working days only: weekends and public holidays are not counted. */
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
