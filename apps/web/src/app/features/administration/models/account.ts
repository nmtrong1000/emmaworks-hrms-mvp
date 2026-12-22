import type { components } from '@app/core/api/schema';
import type { StaffRole } from '@app/core/auth/role';
import type { PageTab } from '@app/shared/components/page-tabs';

type Schemas = components['schemas'];

export type UserAccount = Schemas['UserAccountDto'];
export type ProfileListItem = Schemas['EmployeeListItemDto'];
export type AccountLanguage = Schemas['Language'];
export type AuditLogEntry = Schemas['AuditLogEntryDto'];

export const ROLE_ICONS: Readonly<Record<StaffRole, string>> = {
  EMPLOYEE: 'person',
  HR: 'admin_panel_settings',
  MANAGER: 'supervisor_account',
};
export const ACCOUNT_TABS: readonly PageTab[] = [
  { path: '/accounts', label: 'administration.accounts.tabs.accounts' },
  { path: '/accounts/not-invited', label: 'administration.accounts.notInvited' },
];
