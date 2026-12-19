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
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { type Observable, filter, map, switchMap } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { FileTransfer } from '@app/core/files/file-transfer';
import { LanguageService } from '@app/core/i18n/language';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions, toRecordOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { APPROVAL_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { Person } from '@app/shared/components/person';
import { RejectDialog, type RejectDialogData } from '@app/shared/components/reject-dialog';
import { StatusChip } from '@app/shared/components/status-chip';
import {
  LEAVE_STATUSES,
  LEAVE_STATUS_TONE,
  type LeaveRequest,
  describePeriod,
  formatDays,
} from '@app/features/leave/models/leave';
import { LeaveTypesStore } from '@app/features/leave/services/leave-types-store';

@Component({
  selector: 'app-leave-approvals-page',
  imports: [
    DataTable,
    TableCell,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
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
  private readonly leaveTypes = inject(LeaveTypesStore);

  protected readonly statusTone = LEAVE_STATUS_TONE;
  protected readonly tabs = APPROVAL_TABS;
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly table = createTable({
    name: 'leave-approvals',
    columns: [
      { key: 'person', label: 'leave.fields.employee', sort: 'employeeName' },
      { key: 'type', label: 'leave.fields.type' },
      { key: 'period', label: 'leave.fields.period', sort: 'startDate' },
      { key: 'reason', label: 'leave.fields.reason', sort: 'reason' },
      { key: 'status', label: 'leave.fields.status' },
      { key: 'actions', label: 'common.actions.label' },
    ],
    search: [
      { field: 'employeeName', label: 'common.table.fields.fullName' },
      { field: 'employeeCode', label: 'common.table.fields.employeeCode' },
      { field: 'reason', label: 'common.table.fields.reason' },
    ],
    filters: [
      {
        kind: 'values',
        key: 'leaveTypeId',
        label: 'leave.fields.type',
        options: () => toRecordOptions(this.leaveTypes.items()),
      },
      { kind: 'dates', label: 'leave.fields.period' },
      {
        kind: 'values',
        key: 'status',
        label: 'leave.fields.status',
        options: toEnumOptions('LeaveRequestStatus', LEAVE_STATUSES),
        default: ['PENDING'],
      },
    ],
    load: (query: QueryParams<'/leave-requests'>) => this.api.getPage('/leave-requests', { query }),
  });

  constructor() {
    // Without them the filter has nothing to pick; the list itself still loads.
    this.leaveTypes
      .load()
      .pipe(takeUntilDestroyed())
      .subscribe({ error: () => undefined });
  }

  protected formatDays(value: string): string {
    return formatDays(value, this.language.current());
  }

  protected describePeriod(request: LeaveRequest): string {
    return describePeriod(request, (half) =>
      String(this.translate.instant(`enums.DayHalf.${half}`)),
    );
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
              type: request.leaveTypeName,
              period: this.describePeriod(request),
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
