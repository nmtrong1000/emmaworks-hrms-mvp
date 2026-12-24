import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';
import { ROLES } from '@app/core/auth/role';

export const EMPLOYEES_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.employees',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    loadComponent: () => import('./pages/employees-page').then((m) => m.EmployeesPage),
  },
  {
    path: 'new',
    title: 'employees.form.newTitle',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    loadComponent: () => import('./pages/employee-form-page').then((m) => m.EmployeeFormPage),
  },
  {
    path: ':id',
    title: 'employees.form.editTitle',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    loadComponent: () => import('./pages/employee-form-page').then((m) => m.EmployeeFormPage),
  },
];

export const CONTRACTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.contracts',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    loadComponent: () => import('./pages/contracts-page').then((m) => m.ContractsPage),
  },
  {
    path: 'new',
    title: 'employees.contracts.add',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    loadComponent: () => import('./pages/new-contract-page').then((m) => m.NewContractPage),
  },
  {
    path: ':id',
    title: 'employees.contracts.contract',
    canActivate: [roleGuard],
    data: { ...allowRoles(ROLES.HR, ROLES.MANAGER), isOwn: false },
    loadComponent: () => import('./pages/contract-page').then((m) => m.ContractPage),
  },
];

export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.profile',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE),
    loadComponent: () => import('./pages/profile-page').then((m) => m.ProfilePage),
  },
  {
    path: 'contracts/:id',
    title: 'employees.contracts.contract',
    canActivate: [roleGuard],
    data: { ...allowRoles(ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE), isOwn: true },
    loadComponent: () => import('./pages/contract-page').then((m) => m.ContractPage),
  },
];

export const APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    loadComponent: () => import('./pages/approvals-page').then((m) => m.ApprovalsPage),
  },
];
