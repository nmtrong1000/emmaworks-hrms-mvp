import { Injectable, inject, signal } from '@angular/core';
import { Observable, defer, map, of, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { LeaveType } from '@app/features/leave/models/leave';

/** Only Admin changes them, and Admin does not request leave, so the list is never reloaded. */
@Injectable({ providedIn: 'root' })
export class LeaveTypesStore {
  private readonly api = inject(ApiClient);
  private isLoaded = false;

  readonly items = signal<readonly LeaveType[]>([]);

  load(): Observable<void> {
    return defer(() =>
      this.isLoaded
        ? of(undefined)
        : this.api.get('/leave/types').pipe(
            tap((types) => {
              this.items.set(types);
              this.isLoaded = true;
            }),
            map(() => undefined),
          ),
    );
  }
}
