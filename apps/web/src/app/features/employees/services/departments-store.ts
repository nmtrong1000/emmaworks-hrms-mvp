import { Injectable, inject, signal } from '@angular/core';
import { Observable, defer, map, of, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { Department } from '@app/features/employees/models/department';

/** Most departments one company has; one page holds them all. */
const PAGE_SIZE = 100;

/**
 * Departments, fetched once per session for the employee form and filter (BRD 4.1).
 * A change on the departments page reloads them.
 */
@Injectable({ providedIn: 'root' })
export class DepartmentsStore {
  private readonly api = inject(ApiClient);
  private isLoaded = false;

  readonly items = signal<readonly Department[]>([]);

  /** Loads the departments unless they are loaded already. */
  load(): Observable<void> {
    return defer(() =>
      this.isLoaded
        ? of(undefined)
        : this.api.getPage('/departments', { query: { pageSize: PAGE_SIZE } }).pipe(
            tap((page) => {
              this.items.set(page.items);
              this.isLoaded = true;
            }),
            map(() => undefined),
          ),
    );
  }

  /** Forgets the departments, so the next load fetches them again. */
  invalidate(): void {
    this.isLoaded = false;
  }
}
