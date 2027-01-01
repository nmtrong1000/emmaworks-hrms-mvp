import { Routes } from '@angular/router';
import { allowRoles, roleGuard } from '@app/core/auth/auth.guards';
import { ROLES } from '@app/core/auth/role';

export const PAYROLL_SETTINGS_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.payrollSettings',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    loadComponent: () => import('./pages/payroll-settings-page').then((m) => m.PayrollSettingsPage),
  },
];
