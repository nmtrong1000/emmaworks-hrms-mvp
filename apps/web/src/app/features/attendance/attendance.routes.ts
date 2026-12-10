import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';

/** `/attendance`: "Chấm công", check-in, check-out, the user's own days and requests (BRD 4.2). */
export const ATTENDANCE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.attendance',
    canActivate: [roleGuard],
    data: allowRoles('HR', 'EMPLOYEE'),
    loadComponent: () => import('./pages/attendance-page').then((m) => m.AttendancePage),
  },
];

/** `/team-attendance`: the daily attendance list for HR (BRD 4.2). */
export const TEAM_ATTENDANCE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.teamAttendance',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/team-attendance-page').then((m) => m.TeamAttendancePage),
  },
];

const approvalsPage = () =>
  import('./pages/attendance-approvals-page').then((m) => m.AttendanceApprovalsPage);

/** `/approvals/corrections`: HR decides on correction requests (BRD 4.2, 4.5). */
export const CORRECTION_APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: { ...allowRoles('HR'), kind: 'corrections' },
    loadComponent: approvalsPage,
  },
];

/** `/approvals/overtime`: HR decides on overtime (BRD 4.2, 4.5). */
export const OVERTIME_APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: { ...allowRoles('HR'), kind: 'overtime' },
    loadComponent: approvalsPage,
  },
];
