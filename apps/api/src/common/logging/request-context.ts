import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext {
  readonly requestId: string;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function getCurrentRequestId(): string | null {
  return requestContext.getStore()?.requestId ?? null;
}
