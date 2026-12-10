import type { components } from '@app/core/api/schema';
import type { StatusTone } from '@app/shared/components/status-chip';

type Schemas = components['schemas'];

export type WorkingCalendarEntry = Schemas['WorkingCalendarEntryDto'];
export type SaveWorkingCalendarEntry = Schemas['SaveWorkingCalendarEntryDto'];
export type WorkingCalendarEntryType = Schemas['WorkingCalendarEntryType'];

export const ENTRY_TYPES: readonly WorkingCalendarEntryType[] = ['DAY_OFF', 'WORKING_DAY'];

/** Status colors of apps/web/docs/DESIGN.md. */
export const ENTRY_TYPE_TONE: Readonly<Record<WorkingCalendarEntryType, StatusTone>> = {
  DAY_OFF: 'cancelled',
  WORKING_DAY: 'approved',
};

/** Calendar days from the start to the end of an entry, both included. */
export function countDays(entry: Pick<WorkingCalendarEntry, 'startDate' | 'endDate'>): number {
  const start = Date.parse(`${entry.startDate}T00:00:00Z`);
  const end = Date.parse(`${entry.endDate}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}
