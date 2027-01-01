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
import { ProposedContract } from '@app/features/employees/components/proposed-contract';
import { ProposedTaxInsurance } from '@app/features/employees/components/proposed-tax-insurance';
import { ProposedDocuments } from '@app/features/employees/components/proposed-documents';
import { ContractsStore } from '@app/features/employees/services/contracts-store';
import { DocumentsStore } from '@app/features/employees/services/documents-store';
import { ChangeValue } from '@app/features/employees/components/change-value';
import { RejectDialog, type RejectDialogData } from '@app/shared/components/reject-dialog';
import {
  type ProfileChangeRequest,
  type ProposedDocument,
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
    ProposedContract,
    ProposedDocuments,
    ProposedTaxInsurance,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './approvals-page.html',
  styleUrl: './approvals-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApprovalsPage {
  private readonly api = inject(ApiClient);
  private readonly contracts = inject(ContractsStore);
  private readonly documents = inject(DocumentsStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly approvalTabs = APPROVAL_TABS;
  protected readonly statuses = REQUEST_STATUSES;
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
    search: 'common.table.search.person',
    filters: [
      { kind: 'dates', label: 'employees.approvals.createdAt' },
      {
        kind: 'values',
        key: 'status',
        label: 'employees.fields.status',
        options: toEnumOptions('ProfileChangeRequestStatus', Object.values(REQUEST_STATUSES)),
        default: [REQUEST_STATUSES.PENDING],
      },
    ],
    load: (query: QueryParams<'/employees/profile-change-requests'>) =>
      this.api.getPage('/employees/profile-change-requests', { query }),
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
            return this.api.post('/employees/profile-change-requests/{id}/approve', null, {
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
                  '/employees/profile-change-requests/{id}/reject',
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

  protected download(request: ProfileChangeRequest, document: ProposedDocument): void {
    this.open(this.documents.downloadProposed('approver', request.id, document.id));
  }

  protected downloadSignedCopy(request: ProfileChangeRequest): void {
    this.open(this.contracts.downloadProposedSignedCopy('approver', request.id));
  }

  private open(opened: Observable<void>): void {
    this.busy.set(true);
    this.errorKey.set(null);
    opened.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorKey.set(getErrorKey(error));
      },
    });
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
        // Someone else may have decided it: show the list as it is now.
        this.table.reload();
      },
    });
  }
}
