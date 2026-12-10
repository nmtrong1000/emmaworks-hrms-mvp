import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '@env/environment';
import { ApiError, type ApiErrorDetail, ClientErrorCode } from './api-error';
import type { paths } from './schema';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Paths that have an operation for this method. */
export type PathOf<M extends Method> = {
  [P in keyof paths]: paths[P] extends Record<M, object> ? P : never;
}[keyof paths];

type Operation<P extends keyof paths, M extends Method> =
  paths[P] extends Record<M, infer O> ? O : never;

type JsonOf<R> = R extends { content: { 'application/json': infer B } } ? B : never;

/** The body of the success response: 200 or 201. */
type SuccessBody<O> = O extends { responses: infer R }
  ? R extends { 200: infer S }
    ? JsonOf<S>
    : R extends { 201: infer S }
      ? JsonOf<S>
      : never
  : never;

/** The `data` of an operation's success response; features never see the envelope. */
export type ResponseData<P extends keyof paths, M extends Method> =
  SuccessBody<Operation<P, M>> extends { data: infer D } ? D : never;

/** The `data` of a GET operation's 200 response. */
export type GetData<P extends PathOf<'get'>> = ResponseData<P, 'get'>;

export type RequestBody<P extends keyof paths, M extends Method> =
  Operation<P, M> extends { requestBody: { content: { 'application/json': infer B } } } ? B : never;

type QueryOf<O> = O extends { parameters: { query?: infer Q } } ? NonNullable<Q> : never;
type PathParamsOf<O> = O extends { parameters: { path: infer T } } ? T : never;

/** Path parameters and query of a request, typed by the operation. */
export interface RequestOptions<P extends keyof paths, M extends Method> {
  readonly path?: PathParamsOf<Operation<P, M>>;
  readonly query?: QueryOf<Operation<P, M>>;
}

export interface Pagination {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

/** One page of a list route. */
export interface Page<T> {
  readonly items: T;
  readonly pagination: Pagination;
}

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

function readPagination(body: unknown): Pagination {
  if (typeof body === 'object' && body !== null && 'meta' in body) {
    const meta: unknown = body.meta;
    if (typeof meta === 'object' && meta !== null && 'pagination' in meta) {
      const pagination: unknown = meta.pagination;
      if (
        typeof pagination === 'object' &&
        pagination !== null &&
        'page' in pagination &&
        'pageSize' in pagination &&
        'total' in pagination &&
        typeof pagination.page === 'number' &&
        typeof pagination.pageSize === 'number' &&
        typeof pagination.total === 'number'
      ) {
        return { page: pagination.page, pageSize: pagination.pageSize, total: pagination.total };
      }
    }
  }
  throw new ApiError('UNKNOWN', 200);
}

function getErrorCode(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return null;
  }
  const error: unknown = body.error;
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }
  return typeof error.code === 'string' ? error.code : null;
}

/** The entries of `error.details`. */
function getErrorDetails(body: unknown): ApiErrorDetail[] {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return [];
  }
  const error: unknown = body.error;
  if (typeof error !== 'object' || error === null || !('details' in error)) {
    return [];
  }
  const details: unknown = error.details;
  if (!Array.isArray(details)) {
    return [];
  }
  return details.flatMap((detail: unknown) =>
    typeof detail === 'object' &&
    detail !== null &&
    'field' in detail &&
    typeof detail.field === 'string' &&
    'code' in detail &&
    typeof detail.code === 'string'
      ? [{ field: detail.field, code: detail.code }]
      : [],
  );
}

function toApiError(response: HttpErrorResponse): ApiError {
  const code = getErrorCode(response.error) ?? STATUS_CODES[response.status] ?? 'UNKNOWN';
  return new ApiError(code, response.status, getErrorDetails(response.error));
}

/** `/employees/{id}` with { id: 'x' } becomes `/employees/x`. */
function buildUrl(path: string, parameters: unknown): string {
  const filled = path.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value: unknown =
      typeof parameters === 'object' && parameters !== null
        ? Reflect.get(parameters, name)
        : undefined;
    if (typeof value !== 'string' && typeof value !== 'number') {
      throw new Error(`Missing path parameter ${name}`);
    }
    return encodeURIComponent(String(value));
  });
  return `${environment.apiUrl}${filled}`;
}

function buildParams(query: unknown): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(
    typeof query === 'object' && query !== null ? query : {},
  )) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      params = params.set(key, String(value));
    }
  }
  return params;
}

function rethrowAsApiError(error: unknown): Observable<never> {
  return throwError(() => (error instanceof HttpErrorResponse ? toApiError(error) : error));
}

/** The single API Client: every feature calls the API through it, typed by the generated schema. */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  get<P extends PathOf<'get'>>(
    path: P,
    options: RequestOptions<P, 'get'> = {},
  ): Observable<ResponseData<P, 'get'>> {
    return this.http
      .get<unknown>(buildUrl(path, options.path), { params: buildParams(options.query) })
      .pipe(
        map((body) => this.readData<ResponseData<P, 'get'>>(body)),
        catchError(rethrowAsApiError),
      );
  }

  /** A list route: the items of the page and the paging from `meta`. */
  getPage<P extends PathOf<'get'>>(
    path: P,
    options: RequestOptions<P, 'get'> = {},
  ): Observable<Page<ResponseData<P, 'get'>>> {
    return this.http
      .get<unknown>(buildUrl(path, options.path), { params: buildParams(options.query) })
      .pipe(
        map((body) => ({
          items: this.readData<ResponseData<P, 'get'>>(body),
          pagination: readPagination(body),
        })),
        catchError(rethrowAsApiError),
      );
  }

  post<P extends PathOf<'post'>>(
    path: P,
    body: RequestBody<P, 'post'> | null,
    options: RequestOptions<P, 'post'> = {},
  ): Observable<ResponseData<P, 'post'>> {
    return this.http.post<unknown>(buildUrl(path, options.path), body ?? {}).pipe(
      map((response) => this.readData<ResponseData<P, 'post'>>(response)),
      catchError(rethrowAsApiError),
    );
  }

  put<P extends PathOf<'put'>>(
    path: P,
    body: RequestBody<P, 'put'>,
    options: RequestOptions<P, 'put'> = {},
  ): Observable<ResponseData<P, 'put'>> {
    return this.http.put<unknown>(buildUrl(path, options.path), body).pipe(
      map((response) => this.readData<ResponseData<P, 'put'>>(response)),
      catchError(rethrowAsApiError),
    );
  }

  patch<P extends PathOf<'patch'>>(
    path: P,
    body: RequestBody<P, 'patch'>,
    options: RequestOptions<P, 'patch'> = {},
  ): Observable<ResponseData<P, 'patch'>> {
    return this.http.patch<unknown>(buildUrl(path, options.path), body).pipe(
      map((response) => this.readData<ResponseData<P, 'patch'>>(response)),
      catchError(rethrowAsApiError),
    );
  }

  delete<P extends PathOf<'delete'>>(
    path: P,
    options: RequestOptions<P, 'delete'> = {},
  ): Observable<void> {
    return this.http.delete<unknown>(buildUrl(path, options.path)).pipe(
      map(() => undefined),
      catchError(rethrowAsApiError),
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- T comes from the path's schema.
  private readData<T>(body: unknown): T {
    if (!hasData(body)) {
      throw new ApiError('UNKNOWN', 200);
    }
    // The generated schema describes this path's `data`; the API is the source of the contract.
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    return body.data as T;
  }
}
