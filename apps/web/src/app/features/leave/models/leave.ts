import type { components } from '@app/core/api/schema';
import type { Language } from '@app/core/i18n/translation-loader';
import type { StatusTone } from '@app/shared/components/status-chip';

type Schemas = components['schemas'];

export type LeaveBalance = Schemas['LeaveBalanceDto'];
export type LeaveRequest = Schemas['LeaveRequestDto'];
export type LeaveRequestStatus = Schemas['LeaveRequestStatus'];
export type LeaveType = Schemas['LeaveTypeDto'];
export type DayHalf = Schemas['DayHalf'];

export const LEAVE_STATUSES: readonly LeaveRequestStatus[] = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
];

export const LEAVE_STATUS_TONE: Readonly<Record<LeaveRequestStatus, StatusTone>> = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
};

export const ATTACHMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png';
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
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

export function getMonth(day: string): string {
  return day.slice(0, 7);
}

export function formatDays(days: string, language: Language): string {
  return language === 'vi' ? days.replace('.', ',') : days;
}

export function describePeriod(
  request: Pick<LeaveRequest, 'startDate' | 'startHalf' | 'endDate' | 'endHalf'>,
  halfLabel: (half: DayHalf) => string,
): string {
  const start = request.startHalf === 'AFTERNOON' ? ` (${halfLabel('AFTERNOON')})` : '';
  const end = request.endHalf === 'MORNING' ? ` (${halfLabel('MORNING')})` : '';
  if (request.startDate === request.endDate) {
    const half = request.startHalf === request.endHalf ? ` (${halfLabel(request.startHalf)})` : '';
    return `${request.startDate}${half}`;
  }
  return `${request.startDate}${start} – ${request.endDate}${end}`;
}
