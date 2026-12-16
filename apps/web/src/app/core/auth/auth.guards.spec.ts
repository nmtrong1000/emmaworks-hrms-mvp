import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { allowRoles, authGuard, guestGuard, newPasswordGuard, roleGuard } from './auth.guards';
import { AuthService, type AuthUser } from './auth.service';

@Component({ template: '' })
class Blank {}

const HR: AuthUser = { email: 'hr@emmaworks.store', role: 'HR' };
const EMPLOYEE: AuthUser = { email: 'e@emmaworks.store', role: 'EMPLOYEE' };

function logIn(user: AuthUser | null, newPasswordPending = false): void {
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
}

async function open(url: string): Promise<string> {
  const router = TestBed.inject(Router);
  await router.navigateByUrl(url);
  return router.url;
}

describe('AC-2.04 only a logged-in user opens the app', () => {
  describe('given no user is logged in', () => {
    beforeEach(() => {
      logIn(null);
    });

    it('when a page is opened, then login opens with the page to return to', async () => {
      const url = await open('/leave');

      expect(url).toBe('/login?returnUrl=%2Fleave');
    });
  });
});

describe('AC-2.07 each role opens only its own screens', () => {
  describe('given HR is logged in', () => {
    beforeEach(() => {
      logIn(HR);
    });

    it('when HR opens a screen HR is allowed, then it opens', async () => {
      const url = await open('/leave');

      expect(url).toBe('/leave');
    });
  });

  describe('given Employee is logged in', () => {
    beforeEach(() => {
      logIn(EMPLOYEE);
    });

    it('when Employee opens a screen Employee is not allowed, then the home page opens', async () => {
      const url = await open('/accounts');

      expect(url).toBe('/');
    });
  });
});

describe('auth guards', () => {
  describe('given HR is logged in', () => {
    beforeEach(() => {
      logIn(HR);
    });

    it('when a route that declares no roles is opened, then the home page opens', async () => {
      const url = await open('/no-roles');

      expect(url).toBe('/');
    });

    it('when the login page is opened, then the home page opens', async () => {
      const url = await open('/login');

      expect(url).toBe('/');
    });
  });

  describe('given a login waits for a new password', () => {
    beforeEach(() => {
      logIn(null, true);
    });

    it('when the new password page is opened, then it opens', async () => {
      const url = await open('/login/new-password');

      expect(url).toBe('/login/new-password');
    });
  });

  describe('given no user is logged in and no login waits', () => {
    beforeEach(() => {
      logIn(null, false);
    });

    it('when the new password page is opened, then login opens', async () => {
      const url = await open('/login/new-password');

      expect(url).toBe('/login');
    });
  });
});
