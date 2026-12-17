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

export function shiftMonth(month: string, by: -1 | 1): string {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${String(date.getUTCFullYear())}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
