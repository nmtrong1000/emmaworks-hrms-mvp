import { addDays, getLastDayOfMonth, listDays, parseDay } from '@api/common/datetime/date';

function getDaysAfterMonday(day: string): number {
  return (parseDay(day).getUTCDay() + 6) % 7;
}

/** Whole weeks, Monday to Sunday. */
export function listMonthWeekDays(month: string): string[] {
  const first = `${month}-01`;
  const last = getLastDayOfMonth(month);
  return listDays(
    addDays(first, -getDaysAfterMonday(first)),
    addDays(last, 6 - getDaysAfterMonday(last)),
  );
}

export function isCalendarMonth(month: string, today: string): boolean {
  const years = Number(month.slice(0, 4)) - Number(today.slice(0, 4));
  return Math.abs(years) <= 1;
}
