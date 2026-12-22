import { REQUEST_STATUSES } from '@app/core/api/enums';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, filter, map, switchMap } from 'rxjs';
import { ApiClient, type Page, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { APPROVAL_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { Person } from '@app/shared/components/person';
import { RejectDialog, type RejectDialogData } from '@app/shared/components/reject-dialog';
import { StatusChip } from '@app/shared/components/status-chip';
import {
  REQUEST_STATUS_TONE,
  type RequestKind,
  type RequestRow,
  fromCorrection,
  fromOvertime,
} from '@app/features/attendance/models/attendance-requests';

type RequestQuery = QueryParams<'/attendance/correction-requests'>;

@Component({
  selector: 'app-attendance-approvals-page',
  imports: [
    DataTable,
    TableCell,
    DatePipe,
    MatButtonModule,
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
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  /** Read once: the address of the other kind opens a page of its own. */
  private readonly kind: RequestKind =
    inject(ActivatedRoute).snapshot.data['kind'] === 'overtime' ? 'overtime' : 'corrections';
  protected readonly statuses = REQUEST_STATUSES;
  protected readonly statusTone = REQUEST_STATUS_TONE;
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly tabs = APPROVAL_TABS;
  protected readonly table = createTable({
    name: `${this.kind}-approvals`,
    columns: [
      { key: 'person', label: 'attendance.fields.employee', sort: 'employeeName' },
      {
        key: 'workDate',
        label: 'attendance.fields.date',
        sort: 'workDate',
        text: ({ workDate }: RequestRow) => workDate,
      },
      {
        key: 'times',
        label:
          this.kind === 'overtime' ? 'attendance.requests.time' : 'attendance.requests.proposed',
      },
      { key: 'reason', label: 'attendance.requests.reason', sort: 'reason' },
      { key: 'status', label: 'attendance.fields.status' },
      { key: 'actions', label: 'common.actions.label' },
    ],
    search: 'common.table.search.personOrReason',
    filters: [
      { kind: 'dates', label: 'attendance.fields.date' },
      {
        kind: 'values',
        key: 'status',
        label: 'attendance.fields.status',
        options: toEnumOptions('CorrectionRequestStatus', Object.values(REQUEST_STATUSES)),
        default: [REQUEST_STATUSES.PENDING],
      },
    ],
    load: (query: RequestQuery) => this.loadPage(query),
  });

  protected approve(row: RequestRow): void {
    this.run(
      this.confirm(row, 'common.approvals.approveTitle', 'common.approvals.approve').pipe(
        switchMap(() =>
          this.kind === 'overtime'
            ? this.api.post('/attendance/overtime-requests/{id}/approve', null, {
                path: { id: row.id },
              })
            : this.api.post('/attendance/correction-requests/{id}/approve', null, {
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
        this.kind === 'overtime'
          ? this.api.post(
              '/attendance/overtime-requests/{id}/reject',
              { reason },
              { path: { id: row.id } },
            )
          : this.api.post(
              '/attendance/correction-requests/{id}/reject',
              { reason },
              { path: { id: row.id } },
            ),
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

  private loadPage(query: RequestQuery): Observable<Page<readonly RequestRow[]>> {
    return this.kind === 'overtime'
      ? this.api
          .getPage('/attendance/overtime-requests', { query })
          .pipe(map((page) => ({ ...page, items: page.items.map(fromOvertime) })))
      : this.api
          .getPage('/attendance/correction-requests', { query })
          .pipe(map((page) => ({ ...page, items: page.items.map(fromCorrection) })));
  }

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
        this.notifier.show(doneKey);
        this.table.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorKey.set(getErrorKey(error));
        // Someone may have decided or cancelled it meanwhile: show the list as it is now.
        this.table.reload();
      },
    });
  }
}
