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
import { filter, type Observable } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { AuthService } from '@app/core/auth/auth.service';
import { ROLES } from '@app/core/auth/role';
import { MoneyPipe } from '@app/core/i18n/money';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { POLICY_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { StatusChip } from '@app/shared/components/status-chip';
import { TableCell } from '@app/shared/components/table-cell';
import type { AllowanceType } from '@app/shared/models/allowance-type';
import { AllowanceTypesStore } from '@app/shared/services/allowance-types-store';
import { createTable } from '@app/shared/table-state';
import {
  AllowanceTypeDialog,
  type AllowanceTypeDialogData,
} from '@app/features/administration/components/allowance-type-dialog';

@Component({
  selector: 'app-allowance-types-page',
  imports: [
    DataTable,
    MatButtonModule,
    MatIconModule,
    MoneyPipe,
    PageTabs,
    StatusChip,
    TableCell,
    TranslatePipe,
  ],
  templateUrl: './allowance-types-page.html',
  styleUrl: './allowance-types-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AllowanceTypesPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(AllowanceTypesStore);

  protected readonly canEdit = inject(AuthService).user()?.role === ROLES.ADMIN;
  protected readonly policyTabs = POLICY_TABS;
  protected readonly busy = signal(false);
  protected readonly table = createTable({
    name: 'allowance-types',
    columns: [
      { key: 'name', label: 'administration.allowanceTypes.name', sort: 'name' },
      { key: 'tax', label: 'administration.allowanceTypes.tax' },
      { key: 'insurance', label: 'administration.allowanceTypes.insurance' },
      { key: 'status', label: 'administration.allowanceTypes.status' },
      ...(this.canEdit ? [{ key: 'actions', label: 'common.actions.label' }] : []),
    ],
    search: 'common.table.search.name',
    filters: [
      {
        kind: 'flag',
        key: 'active',
        label: 'administration.allowanceTypes.status',
        options: [
          { value: 'true', label: 'administration.allowanceTypes.active' },
          { value: 'false', label: 'administration.allowanceTypes.inactive' },
        ],
      },
    ],
    load: (query: QueryParams<'/contracts/allowance-types'>) =>
      this.api.getPage('/contracts/allowance-types', { query }),
  });

  protected add(): void {
    this.askType('administration.allowanceTypes.add', null, (type) =>
      this.api.post('/contracts/allowance-types', type),
    );
  }

  protected edit(type: AllowanceType): void {
    this.askType('administration.allowanceTypes.edit', type, (changed) =>
      this.api.patch('/contracts/allowance-types/{id}', changed, { path: { id: type.id } }),
    );
  }

  protected setActive(type: AllowanceType, active: boolean): void {
    const path = { id: type.id };
    this.busy.set(true);
    this.finish(
      active
        ? this.api.post('/contracts/allowance-types/{id}/activate', null, { path })
        : this.api.post('/contracts/allowance-types/{id}/deactivate', null, { path }),
    );
  }

  private askType(
    title: string,
    type: AllowanceType | null,
    save: AllowanceTypeDialogData['save'],
  ): void {
    this.finish(
      this.dialog
        .open<AllowanceTypeDialog, AllowanceTypeDialogData, true>(
          AllowanceTypeDialog,
          createDialogConfig({ title, type, save }, this.injector),
        )
        .afterClosed()
        .pipe(filter((saved) => saved === true)),
    );
  }

  private finish(change: Observable<unknown>): void {
    change.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifier.show('administration.allowanceTypes.saved');
        // The contract form takes its list from the store.
        this.store.invalidate();
        this.table.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifier.showError(getErrorKey(error));
      },
    });
  }
}
