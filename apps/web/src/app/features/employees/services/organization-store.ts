import { Injectable, inject, signal } from '@angular/core';
import { Observable, forkJoin, map, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { OrganizationUnit } from '@app/features/employees/models/employee';

/** Most departments or positions one company has; one page holds them all. */
const PAGE_SIZE = 100;

/**
 * Departments and positions, fetched once per session and reused by every page (BRD 4.1).
 * A change reloads them.
 */
@Injectable({ providedIn: 'root' })
export class OrganizationStore {
  private readonly api = inject(ApiClient);
  private isLoaded = false;

  readonly departments = signal<readonly OrganizationUnit[]>([]);
  readonly positions = signal<readonly OrganizationUnit[]>([]);

  /** Loads both lists unless they are loaded already. */
  load(force = false): Observable<void> {
    return new Observable<void>((subscriber) => {
      if (this.isLoaded && !force) {
        subscriber.next();
        subscriber.complete();
        return;
      }
      return forkJoin([
        this.api.getPage('/departments', { query: { pageSize: PAGE_SIZE } }),
        this.api.getPage('/positions', { query: { pageSize: PAGE_SIZE } }),
      ])
        .pipe(
          tap(([departments, positions]) => {
            this.departments.set(departments.items);
            this.positions.set(positions.items);
            this.isLoaded = true;
          }),
          map(() => undefined),
        )
        .subscribe(subscriber);
    });
  }

  /** Forgets the lists, so the next load fetches them again. */
  invalidate(): void {
    this.isLoaded = false;
  }
}
