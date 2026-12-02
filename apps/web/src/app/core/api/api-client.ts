import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiError, ClientErrorCode } from './api-error';
import type { paths } from './schema';

/** Paths that have a GET operation. */
type GetPath = {
  [P in keyof paths]: paths[P] extends { get: object } ? P : never;
}[keyof paths];

type GetOperation<P extends GetPath> = paths[P] extends { get: infer O } ? O : never;

/** The `data` of a GET operation's 200 response; features never see the envelope. */
export type GetData<P extends GetPath> =
  GetOperation<P> extends {
    responses: { 200: { content: { 'application/json': { data: infer D } } } };
  }
    ? D
    : never;

const STATUS_CODES: Readonly<Partial<Record<number, string>>> = {
  0: ClientErrorCode.NETWORK_ERROR,
  401: ClientErrorCode.UNAUTHENTICATED,
  413: ClientErrorCode.PAYLOAD_TOO_LARGE,
  429: ClientErrorCode.RATE_LIMITED,
  503: ClientErrorCode.SERVICE_UNAVAILABLE,
  504: ClientErrorCode.TIMEOUT,
};

function hasData(body: unknown): body is { data: unknown } {
  return typeof body === 'object' && body !== null && 'data' in body;
}

function errorCode(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return null;
  }
  const error: unknown = body.error;
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }
  return typeof error.code === 'string' ? error.code : null;
}

function toApiError(response: HttpErrorResponse): ApiError {
  const code = errorCode(response.error) ?? STATUS_CODES[response.status] ?? 'UNKNOWN';
  return new ApiError(code, response.status);
}

/** The single API Client: every feature calls the API through it, typed by the generated schema. */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  get<P extends GetPath>(path: P): Observable<GetData<P>> {
    return this.http.get<unknown>(`${environment.apiUrl}${path}`).pipe(
      map((body) => {
        if (!hasData(body)) {
          throw new ApiError('UNKNOWN', 200);
        }
        // The generated schema describes this path's `data`; the API is the source of the contract.
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
        return body.data as GetData<P>;
      }),
      catchError((error: unknown) =>
        throwError(() => (error instanceof HttpErrorResponse ? toApiError(error) : error)),
      ),
    );
  }
}
