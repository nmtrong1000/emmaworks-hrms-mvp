import { DATE_PIPE_DEFAULT_OPTIONS, type DatePipeConfig } from '@angular/common';
import type { Provider } from '@angular/core';

/** ADR 0016: one format in every language. */
const DATE_TIME_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Asia/Ho_Chi_Minh, which has no daylight saving time, so a fixed offset is exact. */
const VIETNAM_OFFSET = '+0700';

/** Makes `{{ value | date }}` show the date and time in Vietnam time (docs/conventions/I18N.md). */
export function provideDateFormat(): Provider {
  const options: DatePipeConfig = { dateFormat: DATE_TIME_FORMAT, timezone: VIETNAM_OFFSET };
  return { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: options };
}

/** Today in Asia/Ho_Chi_Minh as `YYYY-MM-DD`, whatever the time zone of the browser (BRD 2). */
export function getCompanyToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
}
