import { ExecutionContext, createParamDecorator } from '@nestjs/common';
import { Request } from 'express';
import type { Role } from './role';

export interface CurrentUser {
  /** Cognito user id (`sub`). */
  readonly id: string;
  readonly role: Role;
}

export const CURRENT_USER_KEY = 'currentUser';

export type AuthenticatedRequest = Request & { [CURRENT_USER_KEY]?: CurrentUser };

export const LoggedInUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const user = context.switchToHttp().getRequest<AuthenticatedRequest>()[CURRENT_USER_KEY];
  if (user === undefined) {
    throw new Error('LoggedInUser used on a route without the Role Guard');
  }
  return user;
});
