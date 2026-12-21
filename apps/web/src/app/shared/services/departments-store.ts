import { Injectable, inject, signal } from '@angular/core';
import { Observable, defer, map, of, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { Department } from '@app/shared/models/department';

const PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class DepartmentsStore {
  private readonly api = inject(ApiClient);
  private isLoaded = false;

  readonly items = signal<readonly Department[]>([]);

  load(): Observable<void> {
    return defer(() =>
      this.isLoaded
        ? of(undefined)
        : this.api.getPage('/administration/departments', { query: { pageSize: PAGE_SIZE } }).pipe(
            tap((page) => {
              this.items.set(page.items);
              this.isLoaded = true;
            }),
            map(() => undefined),
          ),
    );
  }

  invalidate(): void {
    this.isLoaded = false;
  }
}
