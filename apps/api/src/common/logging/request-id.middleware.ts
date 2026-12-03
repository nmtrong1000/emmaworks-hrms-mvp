import { randomUUID } from 'node:crypto';
import { getCurrentInvoke } from '@codegenie/serverless-express';
import { NextFunction, Request, Response } from 'express';
import { requestContext } from './request-context';

function getApiGatewayRequestId(): string | null {
  const event: unknown = getCurrentInvoke().event;
  if (typeof event !== 'object' || event === null || !('requestContext' in event)) {
    return null;
  }
  const context: unknown = event.requestContext;
  if (typeof context !== 'object' || context === null || !('requestId' in context)) {
    return null;
  }
  return typeof context.requestId === 'string' ? context.requestId : null;
}

/** Gives each request an id: API Gateway's request id on Lambda, a new UUID locally. */
export function requestIdMiddleware(
  _request: Request,
  _response: Response,
  next: NextFunction,
): void {
  const requestId = getApiGatewayRequestId() ?? randomUUID();
  requestContext.run({ requestId }, next);
}
