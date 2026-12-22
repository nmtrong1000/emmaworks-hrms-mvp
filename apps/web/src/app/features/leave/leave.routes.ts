import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';
import { ROLES } from '@app/core/auth/role';

export const LEAVE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.leave',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE),
    loadComponent: () => import('./pages/leave-page').then((m) => m.LeavePage),
  },
];

export const LEAVE_APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    loadComponent: () => import('./pages/leave-approvals-page').then((m) => m.LeaveApprovalsPage),
  },
];

export const LEAVE_CALENDAR_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.leaveCalendar',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE),
    loadComponent: () => import('./pages/leave-calendar-page').then((m) => m.LeaveCalendarPage),
  },
];
