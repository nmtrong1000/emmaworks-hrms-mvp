import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';
import { ROLES } from '@app/core/auth/role';

export const ACCOUNTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.accounts',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/accounts-page').then((m) => m.AccountsPage),
  },
  {
    path: 'not-invited',
    title: 'shell.menu.accounts',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/uninvited-page').then((m) => m.UninvitedPage),
  },
];

export const AUDIT_LOG_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.auditLog',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/audit-log-page').then((m) => m.AuditLogPage),
  },
];

export const CALENDAR_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.calendar',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/calendar-page').then((m) => m.CalendarPage),
  },
];

export const LEAVE_SETTINGS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.leaveSettings',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/leave-settings-page').then((m) => m.LeaveSettingsPage),
  },
];

export const ALLOWANCE_TYPES_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.allowanceTypes',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/allowance-types-page').then((m) => m.AllowanceTypesPage),
  },
];

export const COMPANY_DETAILS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.companyDetails',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/company-details-page').then((m) => m.CompanyDetailsPage),
  },
];

export const CONTRACT_TEMPLATES_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.contractTemplates',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () =>
      import('./pages/contract-templates-page').then((m) => m.ContractTemplatesPage),
  },
];

export const DEPARTMENTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.departments',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/departments-page').then((m) => m.DepartmentsPage),
  },
];

export const POSITIONS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.positions',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/positions-page').then((m) => m.PositionsPage),
  },
];

export const SHIFTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.shifts',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.ADMIN),
    loadComponent: () => import('./pages/shifts-page').then((m) => m.ShiftsPage),
  },
];
