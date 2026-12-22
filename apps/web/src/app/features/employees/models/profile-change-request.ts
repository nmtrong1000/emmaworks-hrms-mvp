import type { components } from '@app/core/api/schema';
import type { StatusTone } from '@app/shared/components/status-chip';

type Schemas = components['schemas'];

export type ProfileChangeRequest = Schemas['ProfileChangeRequestDto'];
export type ProposedDocument = Schemas['ProfileChangeDocumentDto'];
export type ProfileChange = Schemas['ProfileChangeDto'];
export type ProfileChangeRequestStatus = Schemas['ProfileChangeRequestStatus'];

export const REQUEST_STATUS_TONE: Readonly<Record<ProfileChangeRequestStatus, StatusTone>> = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
};
