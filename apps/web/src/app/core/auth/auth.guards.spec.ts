import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import {
  allowRoles,
  authGuard,
  guestGuard,
  newPasswordGuard,
  roleGuard,
  roleMatch,
} from './auth.guards';
import { AuthService, type AuthUser } from './auth.service';

@Component({ template: '' })
class Blank {}

@Component({ template: '' })
class HrPage {}

@Component({ template: '' })
class AdminPage {}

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
            { path: 'employees', component: HrPage, canMatch: [roleMatch], data: allowRoles('HR') },
            {
              path: 'employees',
              component: AdminPage,
              canMatch: [roleMatch],
              data: allowRoles('ADMIN'),
            },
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

/** The page component the router opened for `url`. */
async function getOpenedPage(url: string, user: AuthUser): Promise<unknown> {
  await navigate(url, user);
  const router = TestBed.inject(Router);
  let route = router.routerState.snapshot.root;
  while (route.firstChild !== null) {
    route = route.firstChild;
  }
  return route.component;
}

const HR: AuthUser = { email: 'hr@emmaworks.store', role: 'HR' };
const EMPLOYEE: AuthUser = { email: 'e@emmaworks.store', role: 'EMPLOYEE' };
const ADMIN: AuthUser = { email: 'owner@gmail.com', role: 'ADMIN' };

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

  it('AC-3.02 opens the employee page of the role: HR profiles, Admin names and emails', async () => {
    await expect(getOpenedPage('/employees', HR)).resolves.toBe(HrPage);
    TestBed.resetTestingModule();
    await expect(getOpenedPage('/employees', ADMIN)).resolves.toBe(AdminPage);
  });

  it('BRD 4.5 sends an Employee away from the employee pages', async () => {
    await expect(navigate('/employees', EMPLOYEE)).resolves.toBe('/');
  });
});
