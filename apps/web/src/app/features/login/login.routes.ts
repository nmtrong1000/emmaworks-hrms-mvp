import { Routes } from '@angular/router';
import { guestGuard, newPasswordGuard } from '@app/core/auth/auth.guards';
import { UI_PROVIDERS } from '@app/core/ui/ui-providers';

export const LOGIN_ROUTES: Routes = [
  {
    path: '',
    providers: UI_PROVIDERS,
    children: [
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
        loadComponent: () =>
          import('./pages/forgot-password-page').then((m) => m.ForgotPasswordPage),
      },
    ],
  },
];
