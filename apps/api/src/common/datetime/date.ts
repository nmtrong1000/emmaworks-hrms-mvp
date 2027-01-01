export const COMPANY_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** A calendar day `YYYY-MM-DD` as Prisma stores a `@db.Date`: midnight UTC of that day. */
export function parseDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatOptionalDay(date: Date | null): string | null {
  return date === null ? null : formatDay(date);
}

export function getToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: COMPANY_TIME_ZONE }).format(now);
}

/** The same calendar day `years` years earlier; 29 February becomes 28 February. */
export function subtractYears(day: string, years: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const result = new Date(Date.UTC(year - years, month - 1, date));
  if (result.getUTCMonth() !== month - 1) {
    result.setUTCDate(0);
  }
  return formatDay(result);
}

export function getStartOfDay(day: string): Date {
  // Asia/Ho_Chi_Minh is UTC+7 all year, without daylight saving time.
  return new Date(`${day}T00:00:00.000+07:00`);
}

export function getStartOfNextDay(day: string): Date {
  return new Date(getStartOfDay(day).getTime() + 24 * 60 * 60 * 1000);
}

interface DayRange {
  readonly from?: string;
  readonly to?: string;
}

/** For a `@db.Date` column; both days are included. */
export function toDayFilter({ from, to }: DayRange): { gte?: Date; lte?: Date } {
  return {
    ...(from === undefined ? {} : { gte: parseDay(from) }),
    ...(to === undefined ? {} : { lte: parseDay(to) }),
  };
}

/** For a column that holds a moment; both days are included. */
export function toMomentFilter({ from, to }: DayRange): { gte?: Date; lt?: Date } {
  return {
    ...(from === undefined ? {} : { gte: getStartOfDay(from) }),
    ...(to === undefined ? {} : { lt: getStartOfNextDay(to) }),
  };
}

export function addDays(day: string, days: number): string {
  const result = parseDay(day);
  result.setUTCDate(result.getUTCDate() + days);
  return formatDay(result);
}

export function listDays(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    days.push(day);
  }
  return days;
}

export function isWeekend(day: string): boolean {
  const weekday = parseDay(day).getUTCDay();
  return weekday === 0 || weekday === 6;
}

export function isLeapYear(year: number): boolean {
  return new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
}

export function getLastDayOfMonth(month: string): string {
  const [year, number] = month.split('-').map(Number);
  // Day 0 of the next month is the last day of this one.
  return formatDay(new Date(Date.UTC(year, number, 0)));
}

export function getMonthBefore(month: string): string {
  return addDays(`${month}-01`, -1).slice(0, 7);
}

export function getMonthAfter(month: string): string {
  return addDays(getLastDayOfMonth(month), 1).slice(0, 7);
}

/** Half days as days, such as 39 as `19.5`. */
export function formatHalfDays(halfDays: number): string {
  const days = halfDays / 2;
  return Number.isInteger(days) ? String(days) : days.toFixed(1);
}
