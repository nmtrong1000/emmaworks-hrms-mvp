import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { type Observable, debounceTime, filter, map, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { FileTransfer } from '@app/core/files/file-transfer';
import { LanguageService } from '@app/core/i18n/language';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { APPROVAL_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { Person } from '@app/shared/components/person';
import { RejectDialog, type RejectDialogData } from '@app/shared/components/reject-dialog';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import {
  LEAVE_STATUSES,
  LEAVE_STATUS_TONE,
  type LeaveRequest,
  type LeaveRequestStatus,
  describePeriod,
  formatDays,
} from '@app/features/leave/models/leave';

interface ListFilter {
  readonly status: LeaveRequestStatus | '';
  readonly employeeId: string | undefined;
  readonly date: string | undefined;
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
  readonly version: number;
}

@Component({
  selector: 'app-leave-approvals-page',
  imports: [
    EmptyState,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    NgTemplateOutlet,
    PageTabs,
    Person,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './leave-approvals-page.html',
  styleUrl: './leave-approvals-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveApprovalsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly files = inject(FileTransfer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  /** Set by a link to the leave of one employee on one day. */
  readonly employeeId = input<string>();
  readonly date = input<string>();

  protected readonly statuses = LEAVE_STATUSES;
  protected readonly tabs = APPROVAL_TABS;
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly filter = linkedSignal<ListFilter>(() => ({
    status: this.date() === undefined ? 'PENDING' : '',
    employeeId: this.employeeId(),
    date: this.date(),
    q: '',
    page: 1,
    pageSize: 20,
    version: 0,
  }));
  protected readonly isFiltered = computed(
    () =>
      this.filter().q.trim() !== '' ||
      this.filter().date !== undefined ||
      !['', 'PENDING'].includes(this.filter().status),
  );
  protected readonly emptyMessage = computed(() => {
    if (this.isFiltered()) return 'leave.requests.emptyFiltered';
    return this.filter().status === 'PENDING' ? 'leave.requests.emptyReview' : null;
  });
  protected readonly columns = ['person', 'type', 'period', 'reason', 'status', 'actions'];

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      debounceTime(250),
      switchMap((current) => loadList(this.loadPage(current))),
      keepRowsWhileLoading<LeaveRequest>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<LeaveRequest> },
  );

  protected getTone(request: LeaveRequest): StatusTone {
    return LEAVE_STATUS_TONE[request.status];
  }

  protected typeName(request: LeaveRequest): string {
    return request.leaveTypeName;
  }

  protected days(value: string): string {
    return formatDays(value, this.language.current());
  }

  protected period(request: LeaveRequest): string {
    return describePeriod(request, (half) =>
      String(this.translate.instant(`enums.DayHalf.${half}`)),
    );
  }

  protected setStatus(status: LeaveRequestStatus | ''): void {
    this.filter.update((current) => ({ ...current, status, page: 1 }));
  }

  protected setSearch(q: string): void {
    this.filter.update((current) => ({ ...current, q, page: 1 }));
  }

  protected clearDay(): void {
    void this.router.navigate(['/approvals/leave']);
  }

  protected clearFilters(): void {
    if (this.date() !== undefined) {
      this.clearDay();
      return;
    }
    this.filter.update((current) => ({ ...current, status: '', q: '', page: 1 }));
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((current) => ({
      ...current,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }

  protected approve(request: LeaveRequest): void {
    this.run(
      this.confirm(request, 'common.approvals.approveTitle', 'common.approvals.approve').pipe(
        switchMap(() =>
          this.api.post('/leave-requests/{id}/approve', null, { path: { id: request.id } }),
        ),
      ),
      'leave.requests.approved',
    );
  }

  protected cancel(request: LeaveRequest): void {
    this.run(
      this.confirm(request, 'leave.request.cancelTitle', 'leave.request.cancel').pipe(
        switchMap(() =>
          this.api.post('/leave-requests/{id}/cancel', null, { path: { id: request.id } }),
        ),
      ),
      'leave.request.cancelled',
    );
  }

  protected reject(request: LeaveRequest): void {
    const data: RejectDialogData = {
      name: request.employeeName,
      save: (reason) =>
        this.api.post('/leave-requests/{id}/reject', { reason }, { path: { id: request.id } }),
    };
    this.run(
      this.dialog
        .open<RejectDialog, RejectDialogData, true>(
          RejectDialog,
          createDialogConfig(data, this.injector),
        )
        .afterClosed()
        .pipe(filter((rejected) => rejected === true)),
      'common.approvals.rejected',
    );
  }

  protected download(request: LeaveRequest): void {
    this.errorKey.set(null);
    this.api
      .get('/leave-requests/{id}/attachment/download-url', { path: { id: request.id } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (link) => {
          this.files.download(link.url);
        },
        error: (error: unknown) => {
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  private loadPage(current: ListFilter) {
    return this.api.getPage('/leave-requests', {
      query: {
        page: current.page,
        pageSize: current.pageSize,
        status: current.status === '' ? undefined : current.status,
        employeeId: current.employeeId,
        from: current.date,
        to: current.date,
        q: current.q.trim() === '' ? undefined : current.q.trim(),
      },
    });
  }

  private confirm(request: LeaveRequest, title: string, confirm: string): Observable<true> {
    return this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title,
            message: 'leave.requests.confirmMessage',
            confirm,
            parameters: {
              name: request.employeeName,
              type: this.typeName(request),
              period: this.period(request),
            },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed): confirmed is true => confirmed === true),
        map(() => {
          this.busy.set(true);
          return true as const;
        }),
      );
  }

  private run(action: Observable<unknown>, doneKey: string): void {
    this.errorKey.set(null);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifier.show(doneKey);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorKey.set(getErrorKey(error));
        // Someone may have decided or cancelled it meanwhile: show the list as it is now.
        this.reload();
      },
    });
  }

  private reload(): void {
    this.filter.update((current) => ({ ...current, version: current.version + 1 }));
  }
}
