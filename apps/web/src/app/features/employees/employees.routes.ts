import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';

/** `/employees`: HR's employee profiles. */
export const EMPLOYEES_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.employees',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/employees-page').then((m) => m.EmployeesPage),
  },
  {
    path: 'new',
    title: 'employees.form.newTitle',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/employee-form-page').then((m) => m.EmployeeFormPage),
  },
  {
    path: ':id',
    title: 'employees.form.editTitle',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/employee-form-page').then((m) => m.EmployeeFormPage),
  },
];

/** `/departments`: Admin's list of departments; HR views it under `/policies`. */
export const DEPARTMENTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.departments',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/departments-page').then((m) => m.DepartmentsPage),
  },
];

/** `/positions`: Admin's list of positions; HR views it under `/policies`. */
export const POSITIONS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.positions',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/positions-page').then((m) => m.PositionsPage),
  },
];

/** `/profile`: "Hồ sơ của tôi", the user's own profile and change requests. */
export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.profile',
    canActivate: [roleGuard],
    data: allowRoles('HR', 'EMPLOYEE'),
    loadComponent: () => import('./pages/profile-page').then((m) => m.ProfilePage),
  },
];

/** `/approvals`: "Duyệt yêu cầu", HR decides on profile change requests. */
export const APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/approvals-page').then((m) => m.ApprovalsPage),
  },
];

/** `/shifts`: Admin's list of shifts; HR views it under `/policies`. */
export const SHIFTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.shifts',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/shifts-page').then((m) => m.ShiftsPage),
  },
];
