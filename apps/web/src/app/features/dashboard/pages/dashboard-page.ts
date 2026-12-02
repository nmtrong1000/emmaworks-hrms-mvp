import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of } from 'rxjs';
import { ApiClient } from '../../../core/api/api-client';
import { Health, HealthStatus } from '../../../core/api/health-status';

type HealthState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly health: Health }
  | { readonly kind: 'failed' };

/** Dashboard, the page opened at /: the greeting, and whether the API and the database answer (phase 1). */
@Component({
  selector: 'app-dashboard-page',
  imports: [DatePipe, MatCardModule, TranslatePipe],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly apiClient = inject(ApiClient);

  protected readonly state = toSignal(
    this.apiClient.get('/health').pipe(
      map((health): HealthState => ({ kind: 'loaded', health })),
      catchError(() => of<HealthState>({ kind: 'failed' })),
    ),
    { initialValue: { kind: 'loading' } satisfies HealthState },
  );

  protected readonly apiStatus = computed((): HealthStatus | null => {
    const state = this.state();
    return state.kind === 'loading' ? null : state.kind === 'loaded' ? state.health.status : 'DOWN';
  });

  protected readonly databaseStatus = computed((): HealthStatus | null => {
    const state = this.state();
    return state.kind === 'loading'
      ? null
      : state.kind === 'loaded'
        ? state.health.database.status
        : 'DOWN';
  });

  protected readonly databaseTime = computed((): string | null => {
    const state = this.state();
    return state.kind === 'loaded' ? state.health.database.serverTime : null;
  });
}
