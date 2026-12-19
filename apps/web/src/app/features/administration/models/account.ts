import type { components } from '@app/core/api/schema';
import type { PageTab } from '@app/shared/components/page-tabs';

type Schemas = components['schemas'];

export type UserAccount = Schemas['UserAccountDto'];
export type ProfileListItem = Schemas['EmployeeListItemDto'];
export type AccountLanguage = Schemas['Language'];
export type StaffRole = Schemas['StaffRole'];
export type AuditLogEntry = Schemas['AuditLogEntryDto'];

type AuditAction = Schemas['AuditAction'];
type AuditEntityType = Schemas['AuditEntityType'];

export const LANGUAGES: readonly AccountLanguage[] = ['VI', 'EN'];
export const STAFF_ROLES: readonly StaffRole[] = ['EMPLOYEE', 'HR'];
export const ROLES: readonly UserAccount['role'][] = ['ADMIN', 'HR', 'EMPLOYEE'];
export const ACCOUNT_STATUSES: readonly UserAccount['status'][] = [
  'ACTIVE',
  'DEACTIVATED',
  'CLOSED',
];
export const AUDIT_ACTIONS: readonly AuditAction[] = ['CREATE', 'UPDATE', 'DELETE'];
export const AUDIT_ENTITY_TYPES: readonly AuditEntityType[] = [
  'DEPARTMENT',
  'POSITION',
  'EMPLOYEE',
  'USER_ACCOUNT',
  'EMPLOYEE_DOCUMENT',
  'PROFILE_CHANGE_REQUEST',
  'SHIFT',
  'SHIFT_ASSIGNMENT',
  'WORKING_CALENDAR_ENTRY',
  'ATTENDANCE_RECORD',
  'CORRECTION_REQUEST',
  'OVERTIME_REQUEST',
  'LEAVE_TYPE',
  'LEAVE_ENTITLEMENT',
  'LEAVE_REQUEST',
];

export const ACCOUNT_TABS: readonly PageTab[] = [
  { path: '/accounts', label: 'administration.accounts.tabs.accounts' },
  { path: '/accounts/not-invited', label: 'administration.accounts.notInvited' },
];
