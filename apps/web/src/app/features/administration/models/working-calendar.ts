import type { components } from '@app/core/api/schema';
import type { StatusTone } from '@app/shared/components/status-chip';

type Schemas = components['schemas'];

export type WorkingCalendarEntry = Schemas['WorkingCalendarEntryDto'];
export type SaveWorkingCalendarEntry = Schemas['SaveWorkingCalendarEntryDto'];
export type WorkingCalendarEntryType = Schemas['WorkingCalendarEntryType'];

export const ENTRY_TYPE_TONE: Readonly<Record<WorkingCalendarEntryType, StatusTone>> = {
  DAY_OFF: 'cancelled',
  WORKING_DAY: 'approved',
};
