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

export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.profile',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE),
    loadComponent: () => import('./pages/profile-page').then((m) => m.ProfilePage),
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
