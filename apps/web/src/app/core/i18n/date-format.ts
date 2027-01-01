import { DATE_PIPE_DEFAULT_OPTIONS, type DatePipeConfig } from '@angular/common';
import type { Provider } from '@angular/core';

const DATE_TIME_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Asia/Ho_Chi_Minh, which has no daylight saving time, so a fixed offset is exact. */
const VIETNAM_OFFSET = '+0700';

export function provideDateFormat(): Provider {
  const options: DatePipeConfig = { dateFormat: DATE_TIME_FORMAT, timezone: VIETNAM_OFFSET };
  return { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: options };
}

export function getCompanyToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
}

export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${String(date.getUTCFullYear())}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Both months are included. */
export function listMonths(first: string, last: string): string[] {
  const months: string[] = [];
  for (let month = first; month <= last; month = shiftMonth(month, 1)) {
    months.push(month);
  }
  return months;
}

export function shiftDay(day: string, by: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

/** Both days are included. */
export function countDays(first: string, last: string): number {
  return Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1;
}

const TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Such as 08:30, in Vietnam. */
export function formatTime(moment: string | null): string | null {
  return moment === null ? null : TIME.format(new Date(moment));
}
