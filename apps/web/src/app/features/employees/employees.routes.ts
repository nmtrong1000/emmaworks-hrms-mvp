import { Routes } from '@angular/router';
import { allowRoles, roleGuard, roleMatch } from '@app/core/auth/auth.guards';
import type { UnitKind } from './pages/organization-units-page';

/** `/employees`: HR's profiles; Admin's list of names and work emails (BRD 4.5). */
export const EMPLOYEES_ROUTES: Routes = [
  {
    path: '',
    title: 'shell.menu.employees',
    canMatch: [roleMatch],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/employees-page').then((m) => m.EmployeesPage),
  },
  {
    path: '',
    title: 'shell.menu.employees',
    canMatch: [roleMatch],
    data: allowRoles('ADMIN'),
    loadComponent: () =>
      import('./pages/employee-directory-page').then((m) => m.EmployeeDirectoryPage),
  },
  {
    path: 'new',
    title: 'employees.form.newTitle',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/employee-form-page').then((m) => m.EmployeeFormPage),
  },
  {
    path: ':id',
    title: 'employees.form.editTitle',
    canActivate: [roleGuard],
    data: allowRoles('HR'),
    loadComponent: () => import('./pages/employee-form-page').then((m) => m.EmployeeFormPage),
  },
];

/** `/departments` and `/positions`: the same list page for each, for HR (BRD 4.1). */
function buildUnitRoutes(kind: UnitKind): Routes {
  return [
    {
      path: '',
      title: `shell.menu.${kind}`,
      canActivate: [roleGuard],
      data: { ...allowRoles('HR'), kind },
      loadComponent: () =>
        import('./pages/organization-units-page').then((m) => m.OrganizationUnitsPage),
    },
  ];
}

export const DEPARTMENTS_ROUTES: Routes = buildUnitRoutes('departments');
export const POSITIONS_ROUTES: Routes = buildUnitRoutes('positions');
