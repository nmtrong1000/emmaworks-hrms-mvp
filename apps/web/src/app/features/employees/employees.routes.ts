import { Routes } from '@angular/router';
import { allowRoles, roleGuard, roleMatch } from '@app/core/auth/auth.guards';

/** `/employees`: HR's profiles; Admin's list of names and work emails (BRD 4.5). */
export const EMPLOYEES_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.employees',
    canMatch: [roleMatch],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/employees-page').then((m) => m.EmployeesPage),
  },
  {
    path: '',
    title: 'shell.menu.employees',
    canMatch: [roleMatch],
    data: allowRoles('ADMIN'),
    loadComponent: () =>
      import('./pages/employee-directory-page').then((m) => m.EmployeeDirectoryPage),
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

/** `/departments`: HR's list of departments (BRD 4.1). */
export const DEPARTMENTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.departments',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/departments-page').then((m) => m.DepartmentsPage),
  },
];

/** `/positions`: HR's list of positions (BRD 4.1). */
export const POSITIONS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.positions',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/positions-page').then((m) => m.PositionsPage),
  },
];

/** `/profile`: "Hồ sơ của tôi", the user's own profile and change requests (BRD 4.1). */
export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.profile',
    canActivate: [roleGuard],
    data: allowRoles('HR', 'EMPLOYEE'),
    loadComponent: () => import('./pages/profile-page').then((m) => m.ProfilePage),
  },
];

/** `/approvals`: "Duyệt yêu cầu", HR decides on profile change requests (BRD 4.1). */
export const APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/approvals-page').then((m) => m.ApprovalsPage),
  },
];

/** `/shifts`: HR's list of shifts (BRD 5.1). */
export const SHIFTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.shifts',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/shifts-page').then((m) => m.ShiftsPage),
  },
];
