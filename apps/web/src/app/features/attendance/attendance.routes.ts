import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';

export const ATTENDANCE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.attendance',
    canActivate: [roleGuard],
    data: allowRoles('HR', 'EMPLOYEE'),
    loadComponent: () => import('./pages/attendance-page').then((m) => m.AttendancePage),
  },
];

export const TEAM_ATTENDANCE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.teamAttendance',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/team-attendance-page').then((m) => m.TeamAttendancePage),
  },
];

export const TIMESHEETS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.timesheets',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/timesheets-page').then((m) => m.TimesheetsPage),
  },
  {
    path: ':employeeId',
    title: 'shell.menu.timesheets',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () =>
      import('./pages/employee-timesheet-page').then((m) => m.EmployeeTimesheetPage),
  },
];

const loadApprovalsPage = () =>
  import('./pages/attendance-approvals-page').then((m) => m.AttendanceApprovalsPage);

export const CORRECTION_APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: { ...allowRoles('HR'), kind: 'corrections' },
    loadComponent: loadApprovalsPage,
  },
];

export const OVERTIME_APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: { ...allowRoles('HR'), kind: 'overtime' },
    loadComponent: loadApprovalsPage,
  },
];
