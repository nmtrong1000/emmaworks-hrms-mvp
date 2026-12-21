import { Injectable, inject, signal } from '@angular/core';
import { Observable, defer, map, of, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { Position } from '@app/shared/models/position';

const PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class PositionsStore {
  private readonly api = inject(ApiClient);
  private isLoaded = false;

  readonly items = signal<readonly Position[]>([]);

  load(): Observable<void> {
    return defer(() =>
      this.isLoaded
        ? of(undefined)
        : this.api.getPage('/administration/positions', { query: { pageSize: PAGE_SIZE } }).pipe(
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
