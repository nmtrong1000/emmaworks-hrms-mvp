import { DatePipe, NgTemplateOutlet } from '@angular/common';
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
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, combineLatest, debounceTime, filter, map, switchMap } from 'rxjs';
import { ApiClient, type Page } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { APPROVAL_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { Person } from '@app/shared/components/person';
import { RejectDialog, type RejectDialogData } from '@app/shared/components/reject-dialog';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import {
  type CorrectionRequest,
  type OvertimeRequest,
  REQUEST_STATUSES,
  REQUEST_STATUS_TONE,
  type RequestKind,
  type RequestRow,
  type RequestStatus,
  fromCorrection,
  fromOvertime,
} from '@app/features/attendance/models/attendance-requests';

interface ListFilter {
  /** Empty: every status. */
  readonly status: RequestStatus | '';
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
  /** Raised after a change, so the list loads again. */
  readonly version: number;
}

type RowPage = Observable<Page<readonly RequestRow[]>>;

/**
 * The "Sửa công" and "Tăng ca" tabs of "Duyệt yêu cầu": HR approves or rejects correction and
 * overtime requests (BRD 4.2), their own only as the only active HR user (BRD 3). The route data
 * sets the kind. Staff send and follow theirs on "Chấm công".
 */
@Component({
  selector: 'app-attendance-approvals-page',
  imports: [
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
    MatTableModule,
    NgTemplateOutlet,
    PageTabs,
    Person,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './attendance-approvals-page.html',
  styleUrl: './attendance-approvals-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceApprovalsPage {
  readonly kind = input.required<RequestKind>();

  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = REQUEST_STATUSES;
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  // HR opens the review on what waits for them.
  protected readonly filter = signal<ListFilter>({
    status: 'PENDING',
    q: '',
    page: 1,
    pageSize: 20,
    version: 0,
  });
  protected readonly tabs = APPROVAL_TABS;
  /** A filter beyond the default: a search, or a status other than "pending". */
  protected readonly isFiltered = computed(
    () => this.filter().q.trim() !== '' || !['', 'PENDING'].includes(this.filter().status),
  );
  /** Translation key of the message under an empty list; null for none. */
  protected readonly emptyMessage = computed(() => {
    if (this.isFiltered()) return 'attendance.requests.emptyFiltered';
    return this.filter().status === 'PENDING' ? 'attendance.requests.emptyReview' : null;
  });
  protected readonly columns = ['person', 'workDate', 'times', 'reason', 'status', 'actions'];

  protected readonly state = toSignal(
    combineLatest([toObservable(this.filter), toObservable(this.kind)]).pipe(
      debounceTime(250),
      switchMap(([current, kind]) => loadList(this.loadPage(current, kind))),
      keepRowsWhileLoading<RequestRow>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<RequestRow> },
  );

  protected getTone(row: RequestRow): StatusTone {
    return REQUEST_STATUS_TONE[row.status];
  }

  protected setStatus(status: RequestStatus | ''): void {
    this.filter.update((current) => ({ ...current, status, page: 1 }));
  }

  protected setSearch(q: string): void {
    this.filter.update((current) => ({ ...current, q, page: 1 }));
  }

  protected clearFilters(): void {
    this.filter.update((current) => ({ ...current, status: '', q: '', page: 1 }));
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((current) => ({
      ...current,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }

  protected approve(row: RequestRow): void {
    this.run(
      this.confirm(row, 'common.approvals.approveTitle', 'common.approvals.approve').pipe(
        switchMap(() =>
          this.kind() === 'overtime'
            ? this.api.post('/overtime-requests/{id}/approve', null, { path: { id: row.id } })
            : this.api.post('/correction-requests/{id}/approve', null, {
                path: { id: row.id },
              }),
        ),
      ),
      'attendance.requests.approved',
    );
  }

  protected reject(row: RequestRow): void {
    const data: RejectDialogData = {
      name: row.employeeName,
      save: (reason) =>
        this.kind() === 'overtime'
          ? this.api.post('/overtime-requests/{id}/reject', { reason }, { path: { id: row.id } })
          : this.api.post('/correction-requests/{id}/reject', { reason }, { path: { id: row.id } }),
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

  private loadPage(current: ListFilter, kind: RequestKind): RowPage {
    const query = {
      page: current.page,
      pageSize: current.pageSize,
      status: current.status === '' ? undefined : current.status,
      q: current.q.trim() === '' ? undefined : current.q.trim(),
    };
    const corrections = (page: Page<readonly CorrectionRequest[]>) => ({
      ...page,
      items: page.items.map(fromCorrection),
    });
    const overtime = (page: Page<readonly OvertimeRequest[]>) => ({
      ...page,
      items: page.items.map(fromOvertime),
    });
    return kind === 'overtime'
      ? this.api.getPage('/overtime-requests', { query }).pipe(map(overtime))
      : this.api.getPage('/correction-requests', { query }).pipe(map(corrections));
  }

  /** Emits once the user confirms, and marks the page busy. */
  private confirm(row: RequestRow, title: string, confirm: string): Observable<true> {
    return this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title,
            message: 'attendance.requests.confirmMessage',
            confirm,
            parameters: { name: row.employeeName, date: row.workDate },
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
        this.notifier.show(doneKey, 3000);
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
