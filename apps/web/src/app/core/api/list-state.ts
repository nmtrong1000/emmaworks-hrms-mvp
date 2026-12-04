import { Observable, catchError, map, of, scan, startWith } from 'rxjs';
import type { Page } from './api-client';
import { getErrorKey } from './api-error';

/** A paged list as a page shows it. `isLoading` is true while a newer page is on its way. */
export type ListState<T> =
  | { readonly kind: 'loading' }
  | {
      readonly kind: 'loaded';
      readonly items: readonly T[];
      readonly total: number;
      readonly isLoading: boolean;
    }
  | { readonly kind: 'failed'; readonly errorKey: string };

/** One request of a list as states: loading, then loaded or failed. */
export function loadList<T>(request: Observable<Page<readonly T[]>>): Observable<ListState<T>> {
  return request.pipe(
    map((page): ListState<T> => ({
      kind: 'loaded',
      items: page.items,
      total: page.pagination.total,
      isLoading: false,
    })),
    catchError((error: unknown) =>
      of<ListState<T>>({ kind: 'failed', errorKey: getErrorKey(error) }),
    ),
    startWith<ListState<T>>({ kind: 'loading' }),
  );
}

/**
 * Keeps the rows on screen while the next page loads, so a search or a new page size does not
 * empty the table and make it jump.
 */
export function keepRowsWhileLoading<T>() {
  return scan(
    (previous: ListState<T>, next: ListState<T>): ListState<T> =>
      next.kind === 'loading' && previous.kind === 'loaded'
        ? { ...previous, isLoading: true }
        : next,
    { kind: 'loading' },
  );
}
