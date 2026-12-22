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
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '@app/core/auth/auth.service';
import { ROLES } from '@app/core/auth/role';
import { POLICY_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { type Observable, filter } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import type { FilterOption } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { ColorDot } from '@app/shared/components/color-dot';
import { StatusChip } from '@app/shared/components/status-chip';
import {
  LeaveTypeDialog,
  type LeaveTypeDialogData,
} from '@app/features/administration/components/leave-type-dialog';
import {
  type LeaveType,
  type SaveLeaveType,
} from '@app/features/administration/models/leave-settings';

const YES_NO: readonly FilterOption[] = [
  { value: 'true', label: 'administration.leave.yes' },
  { value: 'false', label: 'administration.leave.no' },
];

@Component({
  selector: 'app-leave-settings-page',
  imports: [
    DataTable,
    ColorDot,
    MatButtonModule,
    MatIconModule,
    StatusChip,
    PageTabs,
    TableCell,
    TranslatePipe,
  ],
  templateUrl: './leave-settings-page.html',
  styleUrl: './leave-settings-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveSettingsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly canEdit = inject(AuthService).user()?.role === ROLES.ADMIN;
  protected readonly policyTabs = POLICY_TABS;
  protected readonly changingId = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);

  protected readonly table = createTable({
    name: 'leave-types',
    columns: [
      { key: 'name', label: 'administration.leave.fields.name', sort: 'name' },
      {
        key: 'maxDays',
        label: 'administration.leave.fields.maxDaysPerRequest',
        sort: 'maxDaysPerRequest',
        numeric: true,
      },
      { key: 'paid', label: 'administration.leave.fields.paid' },
      { key: 'attachments', label: 'administration.leave.fields.attachmentsAllowed' },
      { key: 'status', label: 'administration.leave.fields.status' },
      ...(this.canEdit ? [{ key: 'actions', label: 'common.actions.label' }] : []),
    ],
    search: 'common.table.search.name',
    filters: [
      {
        kind: 'flag',
        key: 'paid',
        label: 'administration.leave.fields.paid',
        options: YES_NO,
      },
      {
        kind: 'flag',
        key: 'attachmentsAllowed',
        label: 'administration.leave.fields.attachmentsAllowed',
        options: YES_NO,
      },
      {
        kind: 'flag',
        key: 'active',
        label: 'administration.leave.fields.status',
        options: [
          { value: 'true', label: 'administration.leave.active' },
          { value: 'false', label: 'administration.leave.inactive' },
        ],
      },
    ],
    load: (query: QueryParams<'/leave/types'>) => this.api.getPage('/leave/types', { query }),
  });

  protected add(): void {
    this.openDialog('administration.leave.addTitle', null, (type) =>
      this.api.post('/leave/types', type),
    );
  }

  protected edit(type: LeaveType): void {
    this.openDialog('administration.leave.editTitle', type, (changes) =>
      this.api.patch('/leave/types/{id}', changes, { path: { id: type.id } }),
    );
  }

  protected setActive(type: LeaveType, active: boolean): void {
    const path = { id: type.id };
    this.run(
      type.id,
      active
        ? this.api.post('/leave/types/{id}/activate', null, { path })
        : this.api.post('/leave/types/{id}/deactivate', null, { path }),
      active ? 'administration.leave.activated' : 'administration.leave.deactivated',
    );
  }

  private openDialog(
    title: string,
    type: LeaveType | null,
    save: (type: SaveLeaveType) => Observable<unknown>,
  ): void {
    const config = createDialogConfig<LeaveTypeDialogData>({ title, type, save }, this.injector);
    this.dialog
      .open<LeaveTypeDialog, LeaveTypeDialogData, true>(LeaveTypeDialog, config)
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('administration.leave.saved');
        this.table.reload();
      });
  }

  private run(id: string, action: Observable<unknown>, doneKey: string): void {
    this.errorKey.set(null);
    this.changingId.set(id);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.changingId.set(null);
        this.notifier.show(doneKey);
        this.table.reload();
      },
      error: (error: unknown) => {
        this.changingId.set(null);
        this.errorKey.set(getErrorKey(error));
      },
    });
  }
}
