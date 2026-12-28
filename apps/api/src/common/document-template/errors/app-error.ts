import type { ErrorCode } from './codes';

export type AppErrorOptions = {
  cause?: unknown;
  publicMessage?: string | undefined;
  context?: Record<string, unknown>;
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly publicMessage: string | undefined; // safe for users
  readonly context: Record<string, unknown>; // filtered by the allowlist later

  constructor(code: ErrorCode, message: string, options?: AppErrorOptions) {
    super(message, options && 'cause' in options ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = code;
    this.publicMessage = options?.publicMessage;
    this.context = options?.context ?? {};
  }
}
