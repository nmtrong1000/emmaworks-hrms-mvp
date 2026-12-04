import { Injectable, inject, signal } from '@angular/core';
import { Observable, defer, map, of, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { Position } from '@app/features/employees/models/position';

/** Most positions one company has; one page holds them all. */
const PAGE_SIZE = 100;

/**
 * Positions, fetched once per session for the employee form (BRD 4.1).
 * A change on the positions page reloads them.
 */
@Injectable({ providedIn: 'root' })
export class PositionsStore {
  private readonly api = inject(ApiClient);
  private isLoaded = false;

  readonly items = signal<readonly Position[]>([]);

  /** Loads the positions unless they are loaded already. */
  load(): Observable<void> {
    return defer(() =>
      this.isLoaded
        ? of(undefined)
        : this.api.getPage('/positions', { query: { pageSize: PAGE_SIZE } }).pipe(
            tap((page) => {
              this.items.set(page.items);
              this.isLoaded = true;
            }),
            map(() => undefined),
          ),
    );
  }

  /** Forgets the positions, so the next load fetches them again. */
  invalidate(): void {
    this.isLoaded = false;
  }
}
