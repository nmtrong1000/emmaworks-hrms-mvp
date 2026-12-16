import type { DayHalf } from '@api/generated/prisma/enums';

/**
 * Code counts whole half days, so sums never round; the API and the database carry days with one
 * decimal: "16.5".
 */

export const HALF_DAYS_PATTERN = /^\d{1,2}(\.[05])?$/;

export function toHalfDays(days: string | number | { toString(): string }): number {
  return Math.round(Number(days.toString()) * 2);
}

export function formatHalfDays(halfDays: number): string {
  const days = halfDays / 2;
  return Number.isInteger(days) ? String(days) : days.toFixed(1);
}

export interface LeavePeriod {
  readonly startDate: string;
  readonly startHalf: DayHalf;
  readonly endDate: string;
  readonly endHalf: DayHalf;
}

export const LeaveDayPart = {
  FULL_DAY: 'FULL_DAY',
  MORNING: 'MORNING',
  AFTERNOON: 'AFTERNOON',
} as const;
export type LeaveDayPart = (typeof LeaveDayPart)[keyof typeof LeaveDayPart];

export function isValidPeriod(period: LeavePeriod): boolean {
  if (period.endDate !== period.startDate) {
    return period.endDate > period.startDate;
  }
  return !(period.startHalf === 'AFTERNOON' && period.endHalf === 'MORNING');
}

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
