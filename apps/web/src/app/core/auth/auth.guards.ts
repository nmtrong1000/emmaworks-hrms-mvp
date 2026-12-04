import { inject } from '@angular/core';
import { type CanActivateFn, type CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import type { Role } from './role';

/** Route data key holding the roles allowed to open a route (BRD 4.5). */
export const ROUTE_ROLES = 'roles';

/** Opens the login page for users not logged in, then brings them back (AC-2.04). */
export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).isLoggedIn()) {
    return true;
  }
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Blocks routes the user's role may not open; the role is read from the Auth Service. */
export const roleGuard: CanActivateFn = (route) => {
  const roles: unknown = route.data[ROUTE_ROLES];
  const role = inject(AuthService).user()?.role;
  if (Array.isArray(roles) && role !== undefined && roles.includes(role)) {
    return true;
  }
  return inject(Router).createUrlTree(['/']);
};

/**
 * Matches a route only for the roles in its data, so one path can open a different page per
 * role (BRD 4.5). Without a match the router tries the next route.
 */
export const roleMatch: CanMatchFn = (route) => {
  const roles: unknown = route.data?.[ROUTE_ROLES];
  const role = inject(AuthService).user()?.role;
  return Array.isArray(roles) && role !== undefined && roles.includes(role);
};

/** The login pages are for users not logged in. */
export const guestGuard: CanActivateFn = () =>
  inject(AuthService).isLoggedIn() ? inject(Router).createUrlTree(['/']) : true;

/** The new password page is only for a login waiting for one (AC-2.02). */
export const newPasswordGuard: CanActivateFn = () =>
  inject(AuthService).isNewPasswordPending() ? true : inject(Router).createUrlTree(['/login']);

/** The roles allowed to open a route, typed. */
export function allowRoles(...roles: Role[]): { [ROUTE_ROLES]: readonly Role[] } {
  return { [ROUTE_ROLES]: roles };
}
