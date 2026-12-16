import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { allowRoles, authGuard, guestGuard, newPasswordGuard, roleGuard } from './auth.guards';
import { AuthService, type AuthUser } from './auth.service';

@Component({ template: '' })
class Blank {}

/** Navigates to `url` through the guarded routes and returns where the router ends up. */
async function navigate(
  url: string,
  user: AuthUser | null,
  newPasswordPending = false,
): Promise<string> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'login', component: Blank, canActivate: [guestGuard] },
        { path: 'login/new-password', component: Blank, canActivate: [newPasswordGuard] },
        {
          path: '',
          canActivate: [authGuard],
          canActivateChild: [authGuard],
          children: [
            { path: '', component: Blank },
            {
              path: 'leave',
              component: Blank,
              canActivate: [roleGuard],
              data: allowRoles('HR', 'EMPLOYEE'),
            },
            {
              path: 'accounts',
              component: Blank,
              canActivate: [roleGuard],
              data: allowRoles('ADMIN'),
            },
            { path: 'no-roles', component: Blank, canActivate: [roleGuard] },
            { path: '**', redirectTo: '' },
          ],
        },
      ]),
      {
        provide: AuthService,
        useValue: {
          user: signal(user),
          isLoggedIn: signal(user !== null),
          isNewPasswordPending: signal(newPasswordPending),
        },
      },
    ],
  });
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  return router.url;
}

const HR: AuthUser = { email: 'hr@emmaworks.store', role: 'HR' };
const EMPLOYEE: AuthUser = { email: 'e@emmaworks.store', role: 'EMPLOYEE' };

describe('auth guards', () => {
  it('AC-2.04 sends a user who is not logged in to login, with the page to return to', async () => {
    await expect(navigate('/leave', null)).resolves.toBe('/login?returnUrl=%2Fleave');
  });

  it('AC-2.07 opens a route the role is allowed', async () => {
    await expect(navigate('/leave', HR)).resolves.toBe('/leave');
  });

  it('AC-2.07 sends a role that is not allowed to the home page', async () => {
    await expect(navigate('/accounts', EMPLOYEE)).resolves.toBe('/');
  });

  it('closes a route that declares no roles', async () => {
    await expect(navigate('/no-roles', HR)).resolves.toBe('/');
  });

  it('sends a logged-in user away from the login page', async () => {
    await expect(navigate('/login', HR)).resolves.toBe('/');
  });

  it('opens the new password page only while a login waits for one', async () => {
    await expect(navigate('/login/new-password', null, true)).resolves.toBe('/login/new-password');
  });

  it('sends anyone else from the new password page to login', async () => {
    await expect(navigate('/login/new-password', null, false)).resolves.toBe('/login');
  });
});
