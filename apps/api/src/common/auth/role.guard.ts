import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CURRENT_USER_KEY, AuthenticatedRequest } from './current-user';
import { Role, getRoleFromGroups } from './role';
import { PUBLIC_KEY, ROLES_KEY } from './roles.decorator';
import { TokenVerifier } from './token-verifier';

const BEARER = /^Bearer (\S+)$/;

/**
 * HLD C3 "Role Guard": runs on every route. Verifies the access token, reads the role from it
 * and rejects roles the route does not allow. A route without @Roles or @Public is closed to all.
 */
@Injectable()
export class RoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenVerifier: TokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(PUBLIC_KEY, targets) === true) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    if (token === undefined) {
      throw new UnauthorizedException('Missing bearer token');
    }
    const verified = await this.tokenVerifier.verify(token).catch(() => {
      throw new UnauthorizedException('Invalid or expired token');
    });

    const role = getRoleFromGroups(verified.groups);
    const allowed = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets) ?? [];
    if (role === null || !allowed.includes(role)) {
      throw new ForbiddenException('The role may not call this route');
    }
    request[CURRENT_USER_KEY] = { id: verified.sub, role };
    return true;
  }
}
