import type { DayHalf } from '@api/generated/prisma/enums';
import { formatDay } from './date';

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

export function toPeriod(request: {
  readonly startDate: Date;
  readonly startHalf: DayHalf;
  readonly endDate: Date;
  readonly endHalf: DayHalf;
}): LeavePeriod {
  return {
    startDate: formatDay(request.startDate),
    startHalf: request.startHalf,
    endDate: formatDay(request.endDate),
    endHalf: request.endHalf,
  };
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
