import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';

/** `/leave`: "Nghỉ phép", the user's annual leave and leave requests. */
export const LEAVE_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.leave',
    canActivate: [roleGuard],
    data: allowRoles('HR', 'EMPLOYEE'),
    loadComponent: () => import('./pages/leave-page').then((m) => m.LeavePage),
  },
];

/** `/approvals/leave`: HR decides on leave requests. */
export const LEAVE_APPROVALS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.approvals',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/leave-approvals-page').then((m) => m.LeaveApprovalsPage),
  },
];
