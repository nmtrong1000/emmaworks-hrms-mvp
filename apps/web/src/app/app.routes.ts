import { Routes } from '@angular/router';
import { allowRoles, authGuard, roleGuard } from './core/auth/auth.guards';
import { ROLES } from './core/auth/role';

/** Each feature's routes carry their own role guards. */
const FEATURE_ROUTES: Routes = [
  {
    path: 'employees',
    loadChildren: () =>
      import('./features/employees/employees.routes').then((m) => m.EMPLOYEES_ROUTES),
  },
  {
    path: 'contracts',
    loadChildren: () =>
      import('./features/employees/employees.routes').then((m) => m.CONTRACTS_ROUTES),
  },
  {
    path: 'departments',
    loadChildren: () =>
      import('./features/administration/administration.routes').then((m) => m.DEPARTMENTS_ROUTES),
  },
  {
    path: 'positions',
    loadChildren: () =>
      import('./features/administration/administration.routes').then((m) => m.POSITIONS_ROUTES),
  },
  {
    path: 'shifts',
    loadChildren: () =>
      import('./features/administration/administration.routes').then((m) => m.SHIFTS_ROUTES),
  },
  {
    path: 'attendance',
    loadChildren: () =>
      import('./features/attendance/attendance.routes').then((m) => m.ATTENDANCE_ROUTES),
  },
  {
    path: 'team-attendance',
    loadChildren: () =>
      import('./features/attendance/attendance.routes').then((m) => m.TEAM_ATTENDANCE_ROUTES),
  },
  {
    path: 'timesheets',
    loadChildren: () =>
      import('./features/attendance/attendance.routes').then((m) => m.TIMESHEETS_ROUTES),
  },
  {
    path: 'profile',
    loadChildren: () =>
      import('./features/employees/employees.routes').then((m) => m.PROFILE_ROUTES),
  },
  {
    path: 'leave',
    loadChildren: () => import('./features/leave/leave.routes').then((m) => m.LEAVE_ROUTES),
  },
  {
    path: 'leave-calendar',
    loadChildren: () =>
      import('./features/leave/leave.routes').then((m) => m.LEAVE_CALENDAR_ROUTES),
  },
  {
    path: 'approvals/leave',
    loadChildren: () =>
      import('./features/leave/leave.routes').then((m) => m.LEAVE_APPROVALS_ROUTES),
  },
  {
    path: 'approvals/corrections',
    loadChildren: () =>
      import('./features/attendance/attendance.routes').then((m) => m.CORRECTION_APPROVALS_ROUTES),
  },
  {
    path: 'approvals/overtime',
    loadChildren: () =>
      import('./features/attendance/attendance.routes').then((m) => m.OVERTIME_APPROVALS_ROUTES),
  },
  {
    path: 'approvals',
    loadChildren: () =>
      import('./features/employees/employees.routes').then((m) => m.APPROVALS_ROUTES),
  },
  {
    path: 'accounts',
    loadChildren: () =>
      import('./features/administration/administration.routes').then((m) => m.ACCOUNTS_ROUTES),
  },
  {
    path: 'calendar',
    loadChildren: () =>
      import('./features/administration/administration.routes').then((m) => m.CALENDAR_ROUTES),
  },
  {
    path: 'leave-settings',
    loadChildren: () =>
      import('./features/administration/administration.routes').then(
        (m) => m.LEAVE_SETTINGS_ROUTES,
      ),
  },
  {
    path: 'allowance-types',
    loadChildren: () =>
      import('./features/administration/administration.routes').then(
        (m) => m.ALLOWANCE_TYPES_ROUTES,
      ),
  },
  {
    path: 'company-details',
    loadChildren: () =>
      import('./features/administration/administration.routes').then(
        (m) => m.COMPANY_DETAILS_ROUTES,
      ),
  },
  {
    path: 'contract-templates',
    loadChildren: () =>
      import('./features/administration/administration.routes').then(
        (m) => m.CONTRACT_TEMPLATES_ROUTES,
      ),
  },
  {
    path: 'policies',
    title: 'shell.menu.policies',
    canActivate: [roleGuard],
    data: allowRoles(ROLES.HR, ROLES.MANAGER),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'company-details' },
      {
        path: 'company-details',
        loadComponent: () =>
          import('./features/administration/pages/company-details-page').then(
            (m) => m.CompanyDetailsPage,
          ),
      },
      {
        path: 'departments',
        loadComponent: () =>
          import('./features/administration/pages/departments-page').then((m) => m.DepartmentsPage),
      },
      {
        path: 'positions',
        loadComponent: () =>
          import('./features/administration/pages/positions-page').then((m) => m.PositionsPage),
      },
      {
        path: 'shifts',
        loadComponent: () =>
          import('./features/administration/pages/shifts-page').then((m) => m.ShiftsPage),
      },
      {
        path: 'calendar',
        loadComponent: () =>
          import('./features/administration/pages/calendar-page').then((m) => m.CalendarPage),
      },
      {
        path: 'leave-types',
        loadComponent: () =>
          import('./features/administration/pages/leave-settings-page').then(
            (m) => m.LeaveSettingsPage,
          ),
      },
      {
        path: 'allowance-types',
        loadComponent: () =>
          import('./features/administration/pages/allowance-types-page').then(
            (m) => m.AllowanceTypesPage,
          ),
      },
      {
        path: 'payroll-settings',
        loadComponent: () =>
          import('./features/payroll/pages/payroll-settings-page').then(
            (m) => m.PayrollSettingsPage,
          ),
      },
    ],
  },
  {
    path: 'audit-log',
    loadChildren: () =>
      import('./features/administration/administration.routes').then((m) => m.AUDIT_LOG_ROUTES),
  },
];

export const routes: Routes = [
  {
    path: 'login',
    loadChildren: () => import('./features/login/login.routes').then((m) => m.LOGIN_ROUTES),
  },
  {
    path: '',
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    canActivate: [authGuard],
    // Checked on every move inside the app too: a user logged out meanwhile goes to login.
    canActivateChild: [authGuard],
    children: [
      {
        path: '',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      ...FEATURE_ROUTES,
    ],
  },
  { path: '**', redirectTo: '' },
];
