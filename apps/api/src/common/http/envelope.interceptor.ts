import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { getCurrentRequestId } from '@api/common/logging/request-context';
import { Paged } from './paged';
import { SuccessResponse } from './response-envelope';

/**
 * Wraps every successful response body in { data, meta }. A route with no body stays empty.
 * A Paged result becomes { data: items, meta: { pagination } }.
 */
@Injectable()
export class EnvelopeInterceptor<T> implements NestInterceptor<
  T,
  SuccessResponse<unknown> | undefined
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessResponse<unknown> | undefined> {
    return next.handle().pipe(
      map((data) => {
        if (data === undefined) {
          return undefined;
        }
        const requestId = getCurrentRequestId();
        if (data instanceof Paged) {
          const { items, total, page, pageSize } = data;
          return { data: items, meta: { requestId, pagination: { page, pageSize, total } } };
        }
        return { data, meta: { requestId } };
      }),
    );
  }
}
