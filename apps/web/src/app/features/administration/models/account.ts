import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type UserAccount = Schemas['UserAccountDto'];
export type ProfileListItem = Schemas['EmployeeListItemDto'];
export type AccountLanguage = Schemas['Language'];
export type StaffRole = Schemas['StaffRole'];
export type AuditLogEntry = Schemas['AuditLogEntryDto'];

export const LANGUAGES: readonly AccountLanguage[] = ['VI', 'EN'];
export const STAFF_ROLES: readonly StaffRole[] = ['EMPLOYEE', 'HR'];
