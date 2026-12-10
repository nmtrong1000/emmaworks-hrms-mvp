import { Injectable, inject, signal } from '@angular/core';
import { Observable, defer, map, of, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { Shift } from '@app/features/employees/models/shift';

/** Most shifts one company has; one page holds them all. */
const PAGE_SIZE = 100;

/**
 * Shifts, fetched once per session for the employee form and the change of shift (BRD 5.1).
 * A change on the shifts page reloads them.
 */
@Injectable({ providedIn: 'root' })
export class ShiftsStore {
  private readonly api = inject(ApiClient);
  private isLoaded = false;

  readonly items = signal<readonly Shift[]>([]);

  /** Loads the shifts unless they are loaded already. */
  load(): Observable<void> {
    return defer(() =>
      this.isLoaded
        ? of(undefined)
        : this.api.getPage('/shifts', { query: { pageSize: PAGE_SIZE } }).pipe(
            tap((page) => {
              this.items.set(page.items);
              this.isLoaded = true;
            }),
            map(() => undefined),
          ),
    );
  }

  /** Forgets the shifts, so the next load fetches them again. */
  invalidate(): void {
    this.isLoaded = false;
  }
}
