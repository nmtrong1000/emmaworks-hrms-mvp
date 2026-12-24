import { Injectable, inject, signal } from '@angular/core';
import { Observable, defer, map, of, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { AllowanceType } from '@app/shared/models/allowance-type';

const PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class AllowanceTypesStore {
  private readonly api = inject(ApiClient);
  private isLoaded = false;

  readonly items = signal<readonly AllowanceType[]>([]);

  load(): Observable<void> {
    return defer(() =>
      this.isLoaded
        ? of(undefined)
        : this.api.getPage('/contracts/allowance-types', { query: { pageSize: PAGE_SIZE } }).pipe(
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
