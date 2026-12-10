import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, filter, forkJoin, map, switchMap } from 'rxjs';
import { ApiClient, type Page } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import {
  REQUEST_STATUS_TONE,
  type RequestRow,
  fromCorrection,
  fromOvertime,
} from '@app/features/attendance/models/attendance-requests';

/** The latest requests of each kind; older ones are rarely needed. */
const REQUEST_PAGE_SIZE = 20;

/**
 * "Yêu cầu của tôi" on "Chấm công": the user's correction and overtime requests, newest first,
 * and cancelling a pending one (BRD 4.2). Like the requests on "Hồ sơ của tôi".
 */
@Component({
  selector: 'app-own-requests',
  imports: [DatePipe, EmptyState, MatButtonModule, MatProgressBarModule, StatusChip, TranslatePipe],
  templateUrl: './own-requests.html',
  styleUrl: './own-requests.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OwnRequests {
  /** Raised by the page after it sends a request, so the list loads again. */
  readonly version = input(0);

  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  /** Raised after a cancel. */
  private readonly cancelled = signal(0);

  protected readonly requests = toSignal(
    toObservable(computed(() => [this.version(), this.cancelled()])).pipe(
      switchMap(() => loadList(this.loadRequests())),
      keepRowsWhileLoading<RequestRow>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<RequestRow> },
  );

  protected getTone(row: RequestRow): StatusTone {
    return REQUEST_STATUS_TONE[row.status];
  }

  protected cancel(row: RequestRow): void {
    const data: ConfirmDialogData = {
      title: 'attendance.requests.cancelTitle',
      message: 'attendance.requests.confirmMessage',
      confirm: 'attendance.requests.cancel',
      parameters: { name: row.employeeName, date: row.workDate },
    };
    this.errorKey.set(null);
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(data, this.injector),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          return row.kind === 'overtime'
            ? this.api.post('/me/overtime-requests/{id}/cancel', null, { path: { id: row.id } })
            : this.api.post('/me/correction-requests/{id}/cancel', null, { path: { id: row.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifier.show('attendance.requests.cancelled', 3000);
          this.cancelled.update((count) => count + 1);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorKey.set(getErrorKey(error));
          // HR may have decided on it meanwhile: show the list as it is now.
          this.cancelled.update((count) => count + 1);
        },
      });
  }

  /** Both kinds together, newest first. */
  private loadRequests(): Observable<Page<readonly RequestRow[]>> {
    const query = { page: 1, pageSize: REQUEST_PAGE_SIZE };
    return forkJoin([
      this.api.getPage('/me/correction-requests', { query }),
      this.api.getPage('/me/overtime-requests', { query }),
    ]).pipe(
      map(([corrections, overtime]) => ({
        items: [...corrections.items.map(fromCorrection), ...overtime.items.map(fromOvertime)].sort(
          (a, b) => b.createdAt.localeCompare(a.createdAt),
        ),
        pagination: {
          ...corrections.pagination,
          total: corrections.pagination.total + overtime.pagination.total,
        },
      })),
    );
  }
}
