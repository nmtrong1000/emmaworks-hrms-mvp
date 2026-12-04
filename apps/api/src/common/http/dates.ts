/** Company time zone for every day boundary (BRD 2). */
export const COMPANY_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** A calendar day `YYYY-MM-DD` as Prisma stores a `@db.Date`: midnight UTC of that day. */
export function parseDay(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

/** A `@db.Date` value as `YYYY-MM-DD`. */
export function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today in the company time zone, as `YYYY-MM-DD`. */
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

/** The first moment of a company day, in UTC. */
export function getStartOfDay(day: string): Date {
  // Asia/Ho_Chi_Minh is UTC+7 all year, without daylight saving time.
  return new Date(`${day}T00:00:00.000+07:00`);
}

/** The first moment of the company day after `day`, in UTC: the end of `day`, exclusive. */
export function getStartOfNextDay(day: string): Date {
  return new Date(getStartOfDay(day).getTime() + 24 * 60 * 60 * 1000);
}
