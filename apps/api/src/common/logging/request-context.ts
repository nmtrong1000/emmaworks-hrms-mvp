import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext {
  readonly requestId: string;
}

/** Holds the request id of the request being handled, so every log line and response can carry it. */
export const requestContext = new AsyncLocalStorage<RequestContext>();

export function getCurrentRequestId(): string | null {
  return requestContext.getStore()?.requestId ?? null;
}
