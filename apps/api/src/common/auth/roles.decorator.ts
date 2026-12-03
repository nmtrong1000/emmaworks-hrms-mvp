import { SetMetadata } from '@nestjs/common';
import { Role } from './role';

export const ROLES_KEY = 'roles';
export const PUBLIC_KEY = 'public';

/** Roles allowed to call a route or every route of a controller (BRD 4.5). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** A route reachable without a token. Only the health check (NFR-08). */
export const Public = () => SetMetadata(PUBLIC_KEY, true);
