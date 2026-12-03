import { Routes } from '@angular/router';
import { guestGuard, newPasswordGuard } from '../../core/auth/auth.guards';

export const LOGIN_ROUTES: Routes = [
  {
    path: '',
    title: 'login.page.title',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'new-password',
    title: 'login.newPassword.title',
    canActivate: [newPasswordGuard],
    loadComponent: () => import('./pages/new-password-page').then((m) => m.NewPasswordPage),
  },
  {
    path: 'forgot-password',
    title: 'login.forgotPassword.title',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/forgot-password-page').then((m) => m.ForgotPasswordPage),
  },
];
