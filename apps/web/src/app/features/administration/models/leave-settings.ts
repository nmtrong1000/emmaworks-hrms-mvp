import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type LeaveType = Schemas['LeaveTypeDto'];
export type BalanceRule = Schemas['BalanceRuleDto'];
export type Gender = Schemas['Gender'];
export type SaveLeaveType = Schemas['CreateLeaveTypeDto'] &
  Pick<Schemas['UpdateLeaveTypeDto'], 'balanceRule'>;

export const DEFAULT_LEAVE_TYPE_COLOR = '#5f6368';

export const LEAVE_TYPE_COLORS = [
  { name: 'blue', code: '#0b6bcb' },
  { name: 'sky', code: '#0288d1' },
  { name: 'cyan', code: '#00838f' },
  { name: 'teal', code: '#00796b' },
  { name: 'emerald', code: '#0a8f5b' },
  { name: 'green', code: '#2e7d32' },
  { name: 'lime', code: '#558b2f' },
  { name: 'olive', code: '#6f7a12' },
  { name: 'amber', code: '#b26a00' },
  { name: 'orange', code: '#c25700' },
  { name: 'wine', code: '#8e1b3a' },
  { name: 'pink', code: '#c2185b' },
  { name: 'magenta', code: '#a6279b' },
  { name: 'purple', code: '#7b3fa0' },
  { name: 'lavender', code: '#8e6bbf' },
  { name: 'navy', code: '#1f3a68' },
  { name: 'steel', code: '#4a6f8a' },
  { name: 'brown', code: '#7a4a2b' },
  { name: 'lightBrown', code: '#9a6b4f' },
  { name: 'gray', code: '#5f6368' },
] as const;

export const HALF_DAYS_PATTERN = /^\d{1,3}([.,][05])?$/;
