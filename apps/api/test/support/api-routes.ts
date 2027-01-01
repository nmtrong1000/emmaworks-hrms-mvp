import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { MetadataScanner, ModulesContainer, Reflector } from '@nestjs/core';
import type { Role } from '@api/common/auth/role';
import { PUBLIC_KEY, ROLES_KEY } from '@api/common/auth/roles.decorator';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRoute {
  readonly module: string;
  readonly method: HttpMethod;
  readonly path: string;
  readonly roles: readonly Role[];
  /** The method and path the route had before phase 13, when they changed. */
  readonly before?: string;
}

/** Every route of the API. */
export const API_ROUTES: readonly ApiRoute[] = [
  { module: 'me', method: 'GET', path: '/me', roles: ['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE'] },
  {
    module: 'me',
    method: 'GET',
    path: '/me/attendance-months/:month',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/attendance/check-in',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/attendance/check-out',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/attendance/today',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/correction-requests',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/correction-requests',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/correction-requests/:id/cancel',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  { module: 'me', method: 'GET', path: '/me/documents', roles: ['HR', 'MANAGER', 'EMPLOYEE'] },
  {
    module: 'me',
    method: 'GET',
    path: '/me/documents/:documentId/download-url',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  { module: 'me', method: 'GET', path: '/me/leave-balance', roles: ['HR', 'MANAGER', 'EMPLOYEE'] },
  {
    module: 'me',
    method: 'POST',
    path: '/me/leave-day-count',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  { module: 'me', method: 'GET', path: '/me/leave-requests', roles: ['HR', 'MANAGER', 'EMPLOYEE'] },
  {
    module: 'me',
    method: 'POST',
    path: '/me/leave-requests',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/leave-requests/:id/attach',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/leave-requests/:id/attachment-uploads',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/leave-requests/:id/attachment/download-url',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/leave-requests/:id/cancel',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/overtime-requests',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/overtime-requests',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/overtime-requests/:id/cancel',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/document-uploads',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/profile-change-requests/:id/documents/:documentId/download-url',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'employees',
    method: 'GET',
    path: '/employees/profile-change-requests/:id/documents/:documentId/download-url',
    roles: ['HR', 'MANAGER'],
  },
  { module: 'me', method: 'GET', path: '/me/profile', roles: ['HR', 'MANAGER', 'EMPLOYEE'] },
  {
    module: 'me',
    method: 'GET',
    path: '/me/profile-change-requests',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/profile-change-requests',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'POST',
    path: '/me/profile-change-requests/:id/cancel',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/timesheets/:month',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  { module: 'employees', method: 'GET', path: '/employees', roles: ['ADMIN', 'HR', 'MANAGER'] },
  { module: 'employees', method: 'POST', path: '/employees', roles: ['HR', 'MANAGER'] },
  { module: 'employees', method: 'GET', path: '/employees/:id', roles: ['HR', 'MANAGER'] },
  { module: 'employees', method: 'PATCH', path: '/employees/:id', roles: ['HR', 'MANAGER'] },
  { module: 'employees', method: 'DELETE', path: '/employees/:id', roles: ['HR', 'MANAGER'] },
  {
    module: 'employees',
    method: 'POST',
    path: '/employees/:id/account',
    roles: ['ADMIN', 'HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'POST',
    path: '/employees/:id/account/resend-invitation',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'POST',
    path: '/employees/:id/document-uploads',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'GET',
    path: '/employees/:id/documents',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'POST',
    path: '/employees/:id/documents',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'DELETE',
    path: '/employees/:id/documents/:documentId',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'GET',
    path: '/employees/:id/documents/:documentId/download-url',
    roles: ['HR', 'MANAGER'],
  },
  { module: 'employees', method: 'POST', path: '/employees/:id/resign', roles: ['HR', 'MANAGER'] },
  {
    module: 'employees',
    method: 'GET',
    path: '/employees/:id/shift-assignments',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'POST',
    path: '/employees/:id/shift-assignments',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'DELETE',
    path: '/employees/:id/shift-assignments/:assignmentId',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'employees',
    method: 'GET',
    path: '/employees/profile-change-requests',
    roles: ['HR', 'MANAGER'],
    before: 'GET /profile-change-requests',
  },
  {
    module: 'employees',
    method: 'POST',
    path: '/employees/profile-change-requests/:id/approve',
    roles: ['HR', 'MANAGER'],
    before: 'POST /profile-change-requests/:id/approve',
  },
  {
    module: 'employees',
    method: 'POST',
    path: '/employees/profile-change-requests/:id/reject',
    roles: ['HR', 'MANAGER'],
    before: 'POST /profile-change-requests/:id/reject',
  },
  {
    module: 'attendance',
    method: 'GET',
    path: '/attendance/correction-requests',
    roles: ['HR', 'MANAGER'],
    before: 'GET /correction-requests',
  },
  {
    module: 'attendance',
    method: 'POST',
    path: '/attendance/correction-requests/:id/approve',
    roles: ['HR', 'MANAGER'],
    before: 'POST /correction-requests/:id/approve',
  },
  {
    module: 'attendance',
    method: 'POST',
    path: '/attendance/correction-requests/:id/reject',
    roles: ['HR', 'MANAGER'],
    before: 'POST /correction-requests/:id/reject',
  },
  {
    module: 'attendance',
    method: 'GET',
    path: '/attendance/days',
    roles: ['HR', 'MANAGER'],
    before: 'GET /attendance-days',
  },
  {
    module: 'attendance',
    method: 'PATCH',
    path: '/attendance/days/:employeeId/:date',
    roles: ['HR', 'MANAGER'],
    before: 'PUT /employees/:employeeId/attendance-days/:date',
  },
  {
    module: 'attendance',
    method: 'GET',
    path: '/attendance/overtime-requests',
    roles: ['HR', 'MANAGER'],
    before: 'GET /overtime-requests',
  },
  {
    module: 'attendance',
    method: 'POST',
    path: '/attendance/overtime-requests/:id/approve',
    roles: ['HR', 'MANAGER'],
    before: 'POST /overtime-requests/:id/approve',
  },
  {
    module: 'attendance',
    method: 'POST',
    path: '/attendance/overtime-requests/:id/reject',
    roles: ['HR', 'MANAGER'],
    before: 'POST /overtime-requests/:id/reject',
  },
  {
    module: 'attendance',
    method: 'GET',
    path: '/attendance/timesheet-months/:month',
    roles: ['HR', 'MANAGER'],
    before: 'GET /timesheet-months/:month',
  },
  {
    module: 'attendance',
    method: 'GET',
    path: '/attendance/timesheets',
    roles: ['HR', 'MANAGER'],
    before: 'GET /timesheets',
  },
  {
    module: 'attendance',
    method: 'GET',
    path: '/attendance/timesheets/:employeeId/:month',
    roles: ['HR', 'MANAGER'],
    before: 'GET /employees/:employeeId/timesheets/:month',
  },
  {
    module: 'leave',
    method: 'GET',
    path: '/leave/balances/:employeeId/:year',
    roles: ['HR', 'MANAGER'],
    before: 'GET /employees/:employeeId/leave-balances/:year',
  },
  {
    module: 'leave',
    method: 'PATCH',
    path: '/leave/balances/:employeeId/:year',
    roles: ['HR', 'MANAGER'],
    before: 'PATCH /employees/:employeeId/leave-balances/:year',
  },
  {
    module: 'leave',
    method: 'GET',
    path: '/leave/calendar-months/:month',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
    before: 'GET /leave-calendar-months/:month',
  },
  {
    module: 'leave',
    method: 'GET',
    path: '/leave/days',
    roles: ['HR', 'MANAGER'],
    before: 'GET /leave-days',
  },
  {
    module: 'leave',
    method: 'GET',
    path: '/leave/requests',
    roles: ['HR', 'MANAGER'],
    before: 'GET /leave-requests',
  },
  {
    module: 'leave',
    method: 'POST',
    path: '/leave/requests/:id/approve',
    roles: ['HR', 'MANAGER'],
    before: 'POST /leave-requests/:id/approve',
  },
  {
    module: 'leave',
    method: 'GET',
    path: '/leave/requests/:id/attachment/download-url',
    roles: ['HR', 'MANAGER'],
    before: 'GET /leave-requests/:id/attachment/download-url',
  },
  {
    module: 'leave',
    method: 'POST',
    path: '/leave/requests/:id/cancel',
    roles: ['HR', 'MANAGER'],
    before: 'POST /leave-requests/:id/cancel',
  },
  {
    module: 'leave',
    method: 'POST',
    path: '/leave/requests/:id/reject',
    roles: ['HR', 'MANAGER'],
    before: 'POST /leave-requests/:id/reject',
  },
  {
    module: 'leave',
    method: 'GET',
    path: '/leave/types',
    roles: ['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE'],
    before: 'GET /leave-types',
  },
  {
    module: 'leave',
    method: 'POST',
    path: '/leave/types',
    roles: ['ADMIN'],
    before: 'POST /leave-types',
  },
  {
    module: 'leave',
    method: 'PATCH',
    path: '/leave/types/:id',
    roles: ['ADMIN'],
    before: 'PATCH /leave-types/:id',
  },
  {
    module: 'leave',
    method: 'POST',
    path: '/leave/types/:id/activate',
    roles: ['ADMIN'],
    before: 'POST /leave-types/:id/activate',
  },
  {
    module: 'leave',
    method: 'POST',
    path: '/leave/types/:id/deactivate',
    roles: ['ADMIN'],
    before: 'POST /leave-types/:id/deactivate',
  },
  {
    module: 'administration',
    method: 'GET',
    path: '/administration/audit-log',
    roles: ['ADMIN'],
    before: 'GET /audit-log',
  },
  {
    module: 'administration',
    method: 'GET',
    path: '/administration/calendar-months/:month',
    roles: ['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE'],
    before: 'GET /calendar-months/:month',
  },
  {
    module: 'administration',
    method: 'GET',
    path: '/administration/departments',
    roles: ['ADMIN', 'HR', 'MANAGER'],
    before: 'GET /departments',
  },
  {
    module: 'administration',
    method: 'POST',
    path: '/administration/departments',
    roles: ['ADMIN'],
    before: 'POST /departments',
  },
  {
    module: 'administration',
    method: 'PATCH',
    path: '/administration/departments/:id',
    roles: ['ADMIN'],
    before: 'PATCH /departments/:id',
  },
  {
    module: 'administration',
    method: 'DELETE',
    path: '/administration/departments/:id',
    roles: ['ADMIN'],
    before: 'DELETE /departments/:id',
  },
  {
    module: 'administration',
    method: 'GET',
    path: '/administration/positions',
    roles: ['ADMIN', 'HR', 'MANAGER'],
    before: 'GET /positions',
  },
  {
    module: 'administration',
    method: 'POST',
    path: '/administration/positions',
    roles: ['ADMIN'],
    before: 'POST /positions',
  },
  {
    module: 'administration',
    method: 'PATCH',
    path: '/administration/positions/:id',
    roles: ['ADMIN'],
    before: 'PATCH /positions/:id',
  },
  {
    module: 'administration',
    method: 'DELETE',
    path: '/administration/positions/:id',
    roles: ['ADMIN'],
    before: 'DELETE /positions/:id',
  },
  {
    module: 'administration',
    method: 'GET',
    path: '/administration/shifts',
    roles: ['ADMIN', 'HR', 'MANAGER'],
    before: 'GET /shifts',
  },
  {
    module: 'administration',
    method: 'POST',
    path: '/administration/shifts',
    roles: ['ADMIN'],
    before: 'POST /shifts',
  },
  {
    module: 'administration',
    method: 'PATCH',
    path: '/administration/shifts/:id',
    roles: ['ADMIN'],
    before: 'PATCH /shifts/:id',
  },
  {
    module: 'administration',
    method: 'DELETE',
    path: '/administration/shifts/:id',
    roles: ['ADMIN'],
    before: 'DELETE /shifts/:id',
  },
  {
    module: 'administration',
    method: 'GET',
    path: '/administration/user-accounts',
    roles: ['ADMIN'],
    before: 'GET /user-accounts',
  },
  {
    module: 'administration',
    method: 'POST',
    path: '/administration/user-accounts',
    roles: ['ADMIN'],
    before: 'POST /user-accounts',
  },
  {
    module: 'administration',
    method: 'PATCH',
    path: '/administration/user-accounts/:id',
    roles: ['ADMIN'],
    before: 'PATCH /user-accounts/:id',
  },
  {
    module: 'administration',
    method: 'POST',
    path: '/administration/user-accounts/:id/activate',
    roles: ['ADMIN'],
    before: 'POST /user-accounts/:id/activate',
  },
  {
    module: 'administration',
    method: 'POST',
    path: '/administration/user-accounts/:id/deactivate',
    roles: ['ADMIN'],
    before: 'POST /user-accounts/:id/deactivate',
  },
  {
    module: 'administration',
    method: 'POST',
    path: '/administration/user-accounts/:id/resend-invitation',
    roles: ['ADMIN'],
    before: 'POST /user-accounts/:id/resend-invitation',
  },
  {
    module: 'administration',
    method: 'GET',
    path: '/administration/working-calendar-entries',
    roles: ['ADMIN', 'HR', 'MANAGER'],
    before: 'GET /working-calendar-entries',
  },
  {
    module: 'administration',
    method: 'POST',
    path: '/administration/working-calendar-entries',
    roles: ['ADMIN'],
    before: 'POST /working-calendar-entries',
  },
  {
    module: 'administration',
    method: 'PATCH',
    path: '/administration/working-calendar-entries/:id',
    roles: ['ADMIN'],
    before: 'PATCH /working-calendar-entries/:id',
  },
  {
    module: 'administration',
    method: 'DELETE',
    path: '/administration/working-calendar-entries/:id',
    roles: ['ADMIN'],
    before: 'DELETE /working-calendar-entries/:id',
  },
  {
    module: 'reports',
    method: 'POST',
    path: '/reports/timesheet-months/:month/export',
    roles: ['HR', 'MANAGER'],
    before: 'POST /timesheet-months/:month/export',
  },
  { module: 'health', method: 'GET', path: '/health', roles: [] },
  {
    module: 'contracts',
    method: 'GET',
    path: '/contracts/allowance-types',
    roles: ['ADMIN', 'HR', 'MANAGER'],
  },
  { module: 'contracts', method: 'POST', path: '/contracts/allowance-types', roles: ['ADMIN'] },
  {
    module: 'contracts',
    method: 'PATCH',
    path: '/contracts/allowance-types/:id',
    roles: ['ADMIN'],
  },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/allowance-types/:id/deactivate',
    roles: ['ADMIN'],
  },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/allowance-types/:id/activate',
    roles: ['ADMIN'],
  },
  { module: 'contracts', method: 'GET', path: '/contracts/next-number', roles: ['HR', 'MANAGER'] },
  { module: 'contracts', method: 'GET', path: '/contracts/employees', roles: ['HR', 'MANAGER'] },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/signed-copy-uploads',
    roles: ['HR', 'MANAGER'],
  },
  { module: 'contracts', method: 'GET', path: '/contracts', roles: ['HR', 'MANAGER'] },
  { module: 'contracts', method: 'POST', path: '/contracts', roles: ['HR', 'MANAGER'] },
  { module: 'contracts', method: 'GET', path: '/contracts/:id', roles: ['HR', 'MANAGER'] },
  { module: 'contracts', method: 'PATCH', path: '/contracts/:id', roles: ['HR', 'MANAGER'] },
  { module: 'contracts', method: 'DELETE', path: '/contracts/:id', roles: ['HR', 'MANAGER'] },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/:id/attach-signed-copy',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'GET',
    path: '/contracts/:id/signed-copy/download-url',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'DELETE',
    path: '/contracts/:id/signed-copy',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/:id/appendices',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'PATCH',
    path: '/contracts/:id/appendices/:appendixId',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'DELETE',
    path: '/contracts/:id/appendices/:appendixId',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/:id/appendices/:appendixId/attach-signed-copy',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'GET',
    path: '/contracts/:id/appendices/:appendixId/signed-copy/download-url',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'DELETE',
    path: '/contracts/:id/appendices/:appendixId/signed-copy',
    roles: ['HR', 'MANAGER'],
  },
  { module: 'me', method: 'GET', path: '/me/contracts', roles: ['HR', 'MANAGER', 'EMPLOYEE'] },
  { module: 'me', method: 'GET', path: '/me/contracts/:id', roles: ['HR', 'MANAGER', 'EMPLOYEE'] },
  {
    module: 'me',
    method: 'GET',
    path: '/me/contracts/:id/signed-copy/download-url',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/contracts/:id/appendices/:appendixId/signed-copy/download-url',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'employees',
    method: 'GET',
    path: '/employees/profile-change-requests/:id/contract-signed-copy/download-url',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/profile-change-requests/:id/contract-signed-copy/download-url',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'administration',
    method: 'GET',
    path: '/administration/company-details',
    roles: ['ADMIN', 'HR', 'MANAGER'],
  },
  {
    module: 'administration',
    method: 'PATCH',
    path: '/administration/company-details',
    roles: ['ADMIN'],
  },
  { module: 'contracts', method: 'GET', path: '/contracts/templates', roles: ['ADMIN'] },
  { module: 'contracts', method: 'POST', path: '/contracts/template-uploads', roles: ['ADMIN'] },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/templates/:kind/replace',
    roles: ['ADMIN'],
  },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/templates/:kind/make-zip',
    roles: ['ADMIN'],
  },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/templates/:kind/try',
    roles: ['ADMIN'],
  },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/:id/make-file',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'contracts',
    method: 'POST',
    path: '/contracts/:id/appendices/:appendixId/make-file',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'me',
    method: 'GET',
    path: '/me/tax-insurance',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'payroll',
    method: 'GET',
    path: '/payroll/pay-periods/current',
    roles: ['HR', 'MANAGER', 'EMPLOYEE'],
  },
  {
    module: 'payroll',
    method: 'GET',
    path: '/payroll/cut-off-days',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'payroll',
    method: 'POST',
    path: '/payroll/cut-off-days',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'payroll',
    method: 'POST',
    path: '/payroll/cut-off-days/preview',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'payroll',
    method: 'GET',
    path: '/payroll/rate-sets',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'payroll',
    method: 'POST',
    path: '/payroll/rate-sets',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'payroll',
    method: 'PATCH',
    path: '/payroll/rate-sets/:id',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'payroll',
    method: 'DELETE',
    path: '/payroll/rate-sets/:id',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'payroll',
    method: 'GET',
    path: '/payroll/tax-insurance/:employeeId',
    roles: ['HR', 'MANAGER'],
  },
  {
    module: 'payroll',
    method: 'PATCH',
    path: '/payroll/tax-insurance/:employeeId',
    roles: ['HR', 'MANAGER'],
  },
];

export const API_MODULES = [...new Set(API_ROUTES.map(({ module }) => module))];

export interface ListedRoute extends ApiRoute {
  readonly isPublic: boolean;
}

/** A path with real values in place of its parameters. */
export function fillParams(path: string): string {
  return path
    .replace(/:month/g, '2027-03')
    .replace(/:year/g, '2027')
    .replace(/:date/g, '2027-03-10')
    .replace(/:\w+/g, '00000000-0000-4000-8000-000000000001');
}

function readModuleName(moduleClass: unknown): string {
  const name = typeof moduleClass === 'function' ? moduleClass.name : '';
  return name
    .replace(/Module$/, '')
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase();
}

/** The routes the running app serves, with the module whose controller declares them. */
export function listRoutes(app: INestApplication): ListedRoute[] {
  const reflector = app.get(Reflector);
  const scanner = new MetadataScanner();
  const routes: ListedRoute[] = [];
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype;
      if (typeof controller !== 'function') {
        continue;
      }
      const prototype: object = controller.prototype;
      const controllerPath = reflector.get<string>(PATH_METADATA, controller);
      for (const name of scanner.getAllMethodNames(prototype)) {
        const handler: unknown = Reflect.get(prototype, name);
        if (typeof handler !== 'function') {
          continue;
        }
        const method = reflector.get<RequestMethod | undefined>(METHOD_METADATA, handler);
        if (method === undefined) {
          continue;
        }
        const path = [controllerPath, reflector.get<string>(PATH_METADATA, handler)]
          .map((part) => part.replace(/^\/+|\/+$/g, ''))
          .filter((part) => part !== '')
          .join('/');
        const isPublic =
          reflector.getAllAndOverride<boolean | undefined>(PUBLIC_KEY, [handler, controller]) ===
          true;
        routes.push({
          module: readModuleName(module.metatype),
          method: RequestMethod[method] as HttpMethod,
          path: `/${path}`,
          roles: isPublic
            ? []
            : (reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [handler, controller]) ??
              []),
          isPublic,
        });
      }
    }
  }
  return routes;
}
