import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';

/** `/accounts`: user accounts, for Admin. */
export const ACCOUNTS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.accounts',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/accounts-page').then((m) => m.AccountsPage),
  },
];

/** `/audit-log`: the audit log, for Admin. */
export const AUDIT_LOG_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.auditLog',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/audit-log-page').then((m) => m.AuditLogPage),
  },
];

/** `/calendar`: holidays and make-up working days, for Admin; HR views them under `/policies`. */
export const CALENDAR_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.calendar',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/calendar-page').then((m) => m.CalendarPage),
  },
];

/** `/leave-settings`: leave types, for Admin; HR views them under `/policies`. */
export const LEAVE_SETTINGS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.leaveSettings',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/leave-settings-page').then((m) => m.LeaveSettingsPage),
  },
];
