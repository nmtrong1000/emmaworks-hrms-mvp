import { DAY_HALVES } from '@app/core/api/enums';
import type { components } from '@app/core/api/schema';
import { shiftMonth } from '@app/core/i18n/date-format';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import type { StatusTone } from '@app/shared/components/status-chip';

type Schemas = components['schemas'];

export type LeaveRequest = Schemas['LeaveRequestDto'];
export type LeaveRequestStatus = Schemas['LeaveRequestStatus'];
export type LeaveType = Schemas['LeaveTypeDto'];
export type DayHalf = Schemas['DayHalf'];
export type LeavePeriod = Pick<LeaveRequest, 'startDate' | 'startHalf' | 'endDate' | 'endHalf'>;

export const LEAVE_STATUS_TONE: Readonly<Record<LeaveRequestStatus, StatusTone>> = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
};

export const ATTACHMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png';
const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
const ATTACHMENT_TYPES: Readonly<Record<string, 'application/pdf' | 'image/jpeg' | 'image/png'>> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

export function getAttachmentContentType(
  fileName: string,
): 'application/pdf' | 'image/jpeg' | 'image/png' | null {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return ATTACHMENT_TYPES[extension] ?? null;
}

/** The same rules as the API and S3, so a wrong file is refused before it is sent. */
export function findAttachmentError(file: File): string | null {
  if (getAttachmentContentType(file.name) === null) {
    return 'leave.attachments.fileType';
  }
  return file.size > ATTACHMENT_MAX_BYTES ? 'validation.fileSize' : null;
}

export function getMonth(day: string): string {
  return day.slice(0, 7);
}

/** The same rule as the API: leave is requested back to the first day of last month. */
export function getFirstRequestDay(today: string): string {
  return `${shiftMonth(getMonth(today), -1)}-01`;
}

export function describePeriod(request: LeavePeriod, halfLabel: (half: DayHalf) => string): string {
  const start =
    request.startHalf === DAY_HALVES.AFTERNOON ? ` (${halfLabel(DAY_HALVES.AFTERNOON)})` : '';
  const end = request.endHalf === DAY_HALVES.MORNING ? ` (${halfLabel(DAY_HALVES.MORNING)})` : '';
  if (request.startDate === request.endDate) {
    const half = request.startHalf === request.endHalf ? ` (${halfLabel(request.startHalf)})` : '';
    return `${request.startDate}${half}`;
  }
  return `${request.startDate}${start} – ${request.endDate}${end}`;
}

const LONGEST_BREAK_DAYS = 31;

/** Null while the calendar of a month it needs is not known. */
export function findReturn(
  { endDate, endHalf }: LeavePeriod,
  closedDays: ReadonlyMap<string, ReadonlySet<string>>,
): { readonly date: string; readonly half: DayHalf } | null {
  if (endHalf === DAY_HALVES.MORNING) {
    return { date: endDate, half: DAY_HALVES.AFTERNOON };
  }
  const last = fromDay(endDate);
  for (let days = 1; days <= LONGEST_BREAK_DAYS; days++) {
    const date = toDay(new Date(last.getFullYear(), last.getMonth(), last.getDate() + days));
    const closed = closedDays.get(getMonth(date));
    if (closed === undefined) return null;
    if (!closed.has(date)) return { date, half: DAY_HALVES.MORNING };
  }
  return null;
}
