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

/** `/settings`: company settings for Admin, the working calendar first. */
export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.settings',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/settings-page').then((m) => m.SettingsPage),
  },
  {
    path: 'leave',
    title: 'shell.menu.settings',
    canActivate: [roleGuard],
    data: allowRoles('ADMIN'),
    loadComponent: () => import('./pages/leave-settings-page').then((m) => m.LeaveSettingsPage),
  },
];
