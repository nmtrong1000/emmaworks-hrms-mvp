import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';

/** `/attendance`: "Chấm công", check-in, check-out and the user's own days (BRD 4.2). */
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
