import { ExecutionContext, createParamDecorator } from '@nestjs/common';
import { Request } from 'express';
import { Role } from './role';

/** The logged-in user, read from the verified access token by the Role Guard. */
export interface CurrentUser {
  /** Cognito user id (`sub`). */
  readonly id: string;
  readonly role: Role;
}

/** Request property the Role Guard writes the user to. */
export const CURRENT_USER_KEY = 'currentUser';

export type AuthenticatedRequest = Request & { [CURRENT_USER_KEY]?: CurrentUser };

/** Controller parameter: the user of a route the Role Guard has let through. */
export const LoggedInUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const user = context.switchToHttp().getRequest<AuthenticatedRequest>()[CURRENT_USER_KEY];
  if (user === undefined) {
    throw new Error('LoggedInUser used on a route without the Role Guard');
  }
  return user;
});
