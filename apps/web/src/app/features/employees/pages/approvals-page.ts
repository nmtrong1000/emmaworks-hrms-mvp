import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, debounceTime, filter, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { APPROVAL_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { Person } from '@app/shared/components/person';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import { ChangeValue } from '@app/features/employees/components/change-value';
import { RejectDialog, type RejectDialogData } from '@app/shared/components/reject-dialog';
import {
  type ProfileChangeRequest,
  type ProfileChangeRequestStatus,
  REQUEST_STATUSES,
  REQUEST_STATUS_TONE,
} from '@app/features/employees/models/profile-change-request';

interface ListFilter {
  /** Empty: every status. */
  readonly status: ProfileChangeRequestStatus | '';
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
  /** Raised after a decision, so the list loads again. */
  readonly version: number;
}

/**
 * "Duyệt yêu cầu" (BRD 4.1): HR approves profile change requests, which go on the profile at once,
 * or rejects them with a reason (AC-4.06); their own only as the only active HR user (AC-4.07).
 */
@Component({
  selector: 'app-approvals-page',
  imports: [
    ChangeValue,
    DatePipe,
    EmptyState,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    PageTabs,
    Person,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './approvals-page.html',
  styleUrl: './approvals-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApprovalsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly approvalTabs = APPROVAL_TABS;
  protected readonly statuses = REQUEST_STATUSES;
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly filter = signal<ListFilter>({
    status: 'PENDING',
    q: '',
    page: 1,
    pageSize: 20,
    version: 0,
  });
  protected readonly isFiltered = computed(() => this.filter().q.trim() !== '');

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      debounceTime(250),
      switchMap((current) =>
        loadList<ProfileChangeRequest>(
          this.api.getPage('/profile-change-requests', {
            query: {
              page: current.page,
              pageSize: current.pageSize,
              status: current.status === '' ? undefined : current.status,
              q: current.q.trim() === '' ? undefined : current.q.trim(),
            },
          }),
        ),
      ),
      keepRowsWhileLoading<ProfileChangeRequest>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<ProfileChangeRequest> },
  );

  protected getTone(request: ProfileChangeRequest): StatusTone {
    return REQUEST_STATUS_TONE[request.status];
  }

  protected setStatus(status: ProfileChangeRequestStatus | ''): void {
    this.filter.update((current) => ({ ...current, status, page: 1 }));
  }

  protected setSearch(q: string): void {
    this.filter.update((current) => ({ ...current, q, page: 1 }));
  }

  protected clearSearch(): void {
    this.setSearch('');
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((current) => ({
      ...current,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }

  protected approve(request: ProfileChangeRequest): void {
    this.decide(
      this.dialog
        .open<ConfirmDialog, ConfirmDialogData, boolean>(
          ConfirmDialog,
          createDialogConfig(
            {
              title: 'common.approvals.approveTitle',
              message: 'employees.approvals.approveConfirm',
              confirm: 'common.approvals.approve',
              parameters: { name: request.employeeName },
            },
            this.injector,
          ),
        )
        .afterClosed()
        .pipe(
          filter((confirmed) => confirmed === true),
          switchMap(() => {
            this.busy.set(true);
            return this.api.post('/profile-change-requests/{id}/approve', null, {
              path: { id: request.id },
            });
          }),
        ),
      'employees.approvals.approved',
    );
  }

  protected reject(request: ProfileChangeRequest): void {
    this.decide(
      this.dialog
        .open<RejectDialog, RejectDialogData, true>(
          RejectDialog,
          createDialogConfig(
            {
              name: request.employeeName,
              hint: 'employees.approvals.reasonHint',
              save: (reason) =>
                this.api.post(
                  '/profile-change-requests/{id}/reject',
                  { reason },
                  { path: { id: request.id } },
                ),
            },
            this.injector,
          ),
        )
        .afterClosed()
        .pipe(filter((rejected) => rejected === true)),
      'common.approvals.rejected',
    );
  }

  private decide(decision: Observable<unknown>, doneKey: string): void {
    this.errorKey.set(null);
    decision.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifier.show(doneKey, 3000);
        this.filter.update((current) => ({ ...current, version: current.version + 1 }));
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorKey.set(getErrorKey(error));
        // Another HR user may have decided it: show the list as it is now.
        this.filter.update((current) => ({ ...current, version: current.version + 1 }));
      },
    });
  }
}
