import { NextFunction, Request, Response } from 'express';

/** HR data must not be kept by browsers or proxies. */
export function noStoreMiddleware(_request: Request, response: Response, next: NextFunction): void {
  response.setHeader('Cache-Control', 'no-store');
  next();
}
