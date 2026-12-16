import type { components } from '@app/core/api/schema';
import type { StatusTone } from '@app/shared/components/status-chip';

type Schemas = components['schemas'];

export type CorrectionRequest = Schemas['CorrectionRequestDto'];
export type OvertimeRequest = Schemas['OvertimeRequestDto'];
export type RequestStatus = Schemas['CorrectionRequestStatus'];
export type OvertimeGroup = Schemas['OvertimeGroup'];

export type RequestKind = 'corrections' | 'overtime';

export const REQUEST_STATUSES: readonly RequestStatus[] = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
];

export const REQUEST_STATUS_TONE: Readonly<Record<RequestStatus, StatusTone>> = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
};

export interface RequestRow {
  readonly kind: RequestKind;
  readonly id: string;
  readonly employeeName: string;
  readonly employeeCode: string;
  readonly workDate: string;
  readonly startAt: string;
  readonly endAt: string | null;
  readonly reason: string;
  readonly status: RequestStatus;
  readonly rejectionReason: string | null;
  readonly createdAt: string;
  readonly selfApproved: boolean;
  readonly canDecide: boolean;
  readonly countedMinutes: number | null;
  readonly group: OvertimeGroup | null;
}

export function fromCorrection(request: CorrectionRequest): RequestRow {
  return {
    ...request,
    kind: 'corrections',
    startAt: request.proposedCheckInAt,
    endAt: request.proposedCheckOutAt,
    countedMinutes: null,
    group: null,
  };
}

export function fromOvertime(request: OvertimeRequest): RequestRow {
  return { ...request, kind: 'overtime' };
}
