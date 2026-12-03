import { Routes } from '@angular/router';
import { allowRoles, authGuard, roleGuard } from './core/auth/auth.guards';
import { MENU_ITEMS } from './shell/menu';

/** Menu items without a screen yet open the "under construction" page, behind their role guard. */
const UNDER_CONSTRUCTION_ROUTES: Routes = MENU_ITEMS.filter((item) => item.path !== '').map(
  (item) => ({
    path: item.path,
    title: item.label,
    canActivate: [roleGuard],
    data: allowRoles(...item.roles),
    loadComponent: () =>
      import('./features/under-construction/pages/under-construction-page').then(
        (m) => m.UnderConstructionPage,
      ),
  }),
);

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
      ...UNDER_CONSTRUCTION_ROUTES,
    ],
  },
  { path: '**', redirectTo: '' },
];
