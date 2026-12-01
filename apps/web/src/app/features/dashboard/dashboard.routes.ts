import { Routes } from '@angular/router';

export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    title: 'dashboard.page.title',
    loadComponent: () => import('./pages/dashboard-page').then((m) => m.DashboardPage),
  },
];
