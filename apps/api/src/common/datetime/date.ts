export const COMPANY_TIME_ZONE = 'Asia/Ho_Chi_Minh';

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

/** Half days as days, such as 39 as `19.5`. */
export function formatHalfDays(halfDays: number): string {
  const days = halfDays / 2;
  return Number.isInteger(days) ? String(days) : days.toFixed(1);
}
