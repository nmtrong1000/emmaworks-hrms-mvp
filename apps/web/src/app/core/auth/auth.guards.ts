import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import type { Role } from './role';

export const ROUTE_ROLES = 'roles';

export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).isLoggedIn()) {
    return true;
  }
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

export const roleGuard: CanActivateFn = (route) => {
  const roles: unknown = route.data[ROUTE_ROLES];
  const role = inject(AuthService).user()?.role;
  if (Array.isArray(roles) && role !== undefined && roles.includes(role)) {
    return true;
  }
  return inject(Router).createUrlTree(['/']);
};

export const guestGuard: CanActivateFn = () =>
  inject(AuthService).isLoggedIn() ? inject(Router).createUrlTree(['/']) : true;

export const newPasswordGuard: CanActivateFn = () =>
  inject(AuthService).isNewPasswordPending() ? true : inject(Router).createUrlTree(['/login']);

export function allowRoles(...roles: Role[]): { [ROUTE_ROLES]: readonly Role[] } {
  return { [ROUTE_ROLES]: roles };
}
