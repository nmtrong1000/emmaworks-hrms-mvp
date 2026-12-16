import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type LeaveType = Schemas['LeaveTypeDto'];
export type BalanceRule = Schemas['BalanceRuleDto'];
export type Gender = Schemas['Gender'];
export type SaveLeaveType = Schemas['CreateLeaveTypeDto'] &
  Pick<Schemas['UpdateLeaveTypeDto'], 'balanceRule'>;

export const HALF_DAYS_PATTERN = /^\d{1,3}([.,][05])?$/;
