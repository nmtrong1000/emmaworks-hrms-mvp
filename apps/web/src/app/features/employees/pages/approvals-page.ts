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
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, filter, switchMap } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { APPROVAL_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { Person } from '@app/shared/components/person';
import { StatusChip } from '@app/shared/components/status-chip';
import { ChangeValue } from '@app/features/employees/components/change-value';
import { RejectDialog, type RejectDialogData } from '@app/shared/components/reject-dialog';
import {
  type ProfileChangeRequest,
  REQUEST_STATUSES,
  REQUEST_STATUS_TONE,
} from '@app/features/employees/models/profile-change-request';

@Component({
  selector: 'app-approvals-page',
  imports: [
    DataTable,
    TableCell,
    ChangeValue,
    DatePipe,
    MatButtonModule,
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
  protected readonly statusTone = REQUEST_STATUS_TONE;
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly table = createTable({
    name: 'profile-changes',
    columns: [
      { key: 'person', label: 'employees.list.employee', sort: 'employeeName' },
      { key: 'createdAt', label: 'employees.approvals.createdAt', sort: 'createdAt' },
      { key: 'changes', label: 'employees.approvals.changes' },
      { key: 'status', label: 'employees.fields.status' },
      { key: 'actions', label: 'common.actions.label' },
    ],
    search: [
      { field: 'employeeName', label: 'common.table.fields.fullName' },
      { field: 'employeeCode', label: 'common.table.fields.employeeCode' },
    ],
    filters: [
      { kind: 'dates', label: 'employees.approvals.createdAt' },
      {
        kind: 'values',
        key: 'status',
        label: 'employees.fields.status',
        options: toEnumOptions('ProfileChangeRequestStatus', REQUEST_STATUSES),
        default: ['PENDING'],
      },
    ],
    load: (query: QueryParams<'/profile-change-requests'>) =>
      this.api.getPage('/profile-change-requests', { query }),
  });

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
        this.notifier.show(doneKey);
        this.table.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorKey.set(getErrorKey(error));
        // Another HR user may have decided it: show the list as it is now.
        this.table.reload();
      },
    });
  }
}
