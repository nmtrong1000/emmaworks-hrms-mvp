import type { components } from '@app/core/api/schema';
import type { StatusTone } from '@app/shared/components/status-chip';

type Schemas = components['schemas'];

export type Employee = Schemas['EmployeeDto'];
export type EmployeeListItem = Schemas['EmployeeListItemDto'];
export type EmployeeStatus = Schemas['EmployeeStatus'];
export type ContractType = Schemas['ContractType'];
export type Gender = Schemas['Gender'];
export type AccountStatus = Schemas['AccountStatus'];
export type OrganizationUnit = Schemas['OrganizationUnitDto'];
export type SaveEmployee = Schemas['CreateEmployeeDto'];

export const CONTRACT_TYPES: readonly ContractType[] = [
  'PROBATION',
  'DEFINITE_TERM',
  'INDEFINITE_TERM',
];
export const GENDERS: readonly Gender[] = ['MALE', 'FEMALE', 'OTHER'];
export const EMPLOYEE_STATUSES: readonly EmployeeStatus[] = ['ACTIVE', 'RESIGNED'];

export const EMPLOYEE_STATUS_TONE: Readonly<Record<EmployeeStatus, StatusTone>> = {
  ACTIVE: 'approved',
  RESIGNED: 'cancelled',
};

export const ACCOUNT_STATUS_TONE: Readonly<Record<AccountStatus, StatusTone>> = {
  ACTIVE: 'approved',
  DEACTIVATED: 'rejected',
  CLOSED: 'cancelled',
};
