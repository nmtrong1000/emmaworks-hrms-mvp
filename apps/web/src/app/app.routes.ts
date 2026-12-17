import { Routes } from '@angular/router';
import { allowRoles, authGuard, roleGuard } from './core/auth/auth.guards';
import { MENU_ITEMS } from './shell/menu';

/** Menu items with a screen; each feature's routes carry their own role guards. */
const FEATURE_ROUTES: Routes = [
  {
    path: 'employees',
    loadChildren: () =>
      import('./features/employees/employees.routes').then((m) => m.EMPLOYEES_ROUTES),
  },
  {
    path: 'departments',
    loadChildren: () =>
      import('./features/employees/employees.routes').then((m) => m.DEPARTMENTS_ROUTES),
  },
  {
    path: 'positions',
    loadChildren: () =>
      import('./features/employees/employees.routes').then((m) => m.POSITIONS_ROUTES),
  },
  {
    path: 'shifts',
    loadChildren: () =>
      import('./features/employees/employees.routes').then((m) => m.SHIFTS_ROUTES),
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
    path: 'policies',
    title: 'shell.menu.policies',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'departments' },
      {
        path: 'departments',
        loadComponent: () =>
          import('./features/employees/pages/departments-page').then((m) => m.DepartmentsPage),
      },
      {
        path: 'positions',
        loadComponent: () =>
          import('./features/employees/pages/positions-page').then((m) => m.PositionsPage),
      },
      {
        path: 'shifts',
        loadComponent: () =>
          import('./features/employees/pages/shifts-page').then((m) => m.ShiftsPage),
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
    ],
  },
  {
    path: 'audit-log',
    loadChildren: () =>
      import('./features/administration/administration.routes').then((m) => m.AUDIT_LOG_ROUTES),
  },
];
const BUILT_PATHS = new Set(FEATURE_ROUTES.map((route) => route.path));

const UNDER_CONSTRUCTION_ROUTES: Routes = MENU_ITEMS.filter(
  (item) => item.path !== '' && !BUILT_PATHS.has(item.path),
).map((item) => ({
  path: item.path,
  title: item.label,
  canActivate: [roleGuard],
  data: allowRoles(...item.roles),
  loadComponent: () =>
    import('./features/under-construction/pages/under-construction-page').then(
      (m) => m.UnderConstructionPage,
    ),
}));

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
      ...UNDER_CONSTRUCTION_ROUTES,
    ],
  },
  { path: '**', redirectTo: '' },
];
