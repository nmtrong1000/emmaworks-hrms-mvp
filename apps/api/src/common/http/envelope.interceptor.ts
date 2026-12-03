import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { getCurrentRequestId } from '@api/common/logging/request-context';
import { SuccessResponse } from './response-envelope';

/** Wraps every successful response body in { data, meta }. A route with no body stays empty. */
@Injectable()
export class EnvelopeInterceptor<T> implements NestInterceptor<T, SuccessResponse<T> | undefined> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessResponse<T> | undefined> {
    return next
      .handle()
      .pipe(
        map((data) =>
          data === undefined ? undefined : { data, meta: { requestId: getCurrentRequestId() } },
        ),
      );
  }
}
