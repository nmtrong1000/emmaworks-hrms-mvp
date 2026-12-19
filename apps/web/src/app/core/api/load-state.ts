import { type Observable, catchError, map, of, scan, startWith } from 'rxjs';
import { getErrorKey } from './api-error';

export type LoadState<T> =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly value: T; readonly isLoading: boolean }
  | { readonly kind: 'failed'; readonly errorKey: string };

export function toLoadState<T>(request: Observable<T>): Observable<LoadState<T>> {
  return request.pipe(
    map((value): LoadState<T> => ({ kind: 'loaded', value, isLoading: false })),
    catchError((error: unknown) =>
      of<LoadState<T>>({ kind: 'failed', errorKey: getErrorKey(error) }),
    ),
  );
}

export function loadValue<T>(request: Observable<T>): Observable<LoadState<T>> {
  return toLoadState(request).pipe(startWith<LoadState<T>>({ kind: 'loading' }));
}

/** Keeps the old value on screen while the next one loads, so the page does not jump. */
export function keepValueWhileLoading<T>() {
  return scan(
    (previous: LoadState<T>, next: LoadState<T>): LoadState<T> =>
      next.kind === 'loading' && previous.kind === 'loaded'
        ? { ...previous, isLoading: true }
        : next,
    { kind: 'loading' },
  );
}
