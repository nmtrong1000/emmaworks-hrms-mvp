import type { components } from '@app/core/api/schema';
import type { PageTab } from '@app/shared/components/page-tabs';

type Schemas = components['schemas'];

export type LeaveType = Schemas['LeaveTypeDto'];
export type BalanceRule = Schemas['BalanceRuleDto'];
export type Gender = Schemas['Gender'];
/** A new type, or the changes to one; only annual leave takes a balance rule. */
export type SaveLeaveType = Schemas['CreateLeaveTypeDto'] &
  Pick<Schemas['UpdateLeaveTypeDto'], 'balanceRule'>;

/** Half days as "14", "16.5" or "16,5". */
export const HALF_DAYS_PATTERN = /^\d{1,3}([.,][05])?$/;

/** The pages of "Cài đặt". */
export const SETTINGS_TABS: readonly PageTab[] = [
  { path: '/settings', label: 'administration.settings.tabs.calendar' },
  { path: '/settings/leave', label: 'administration.settings.tabs.leave' },
];
