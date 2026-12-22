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
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { createTable } from '@app/shared/table-state';
import { POLICY_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { filter, switchMap } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import {
  NameDialog,
  type NameDialogData,
} from '@app/features/administration/components/name-dialog';
import type { Department } from '@app/shared/models/department';
import { DepartmentsStore } from '@app/shared/services/departments-store';

@Component({
  selector: 'app-departments-page',
  imports: [DataTable, MatButtonModule, MatIconModule, PageTabs, TableCell, TranslatePipe],
  templateUrl: './departments-page.html',
  styleUrl: './departments-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DepartmentsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(DepartmentsStore);

  protected readonly canEdit = inject(AuthService).user()?.role === ROLES.ADMIN;
  protected readonly policyTabs = POLICY_TABS;
  protected readonly busy = signal(false);
  protected readonly table = createTable({
    name: 'departments',
    columns: [
      { key: 'name', label: 'administration.departments.name', sort: 'name' },
      {
        key: 'employeeCount',
        label: 'administration.departments.employeeCountHeader',
        sort: 'employeeCount',
        numeric: true,
        text: ({ employeeCount }: Department) => employeeCount,
      },
      ...(this.canEdit ? [{ key: 'actions', label: 'common.actions.label' }] : []),
    ],
    search: 'common.table.search.name',
    load: (query: QueryParams<'/administration/departments'>) =>
      this.api.getPage('/administration/departments', { query }),
  });

  protected add(): void {
    this.askName('administration.departments.add', '', (name) =>
      this.api.post('/administration/departments', { name }),
    );
  }

  protected rename(department: Department): void {
    this.askName('administration.departments.rename', department.name, (name) =>
      this.api.patch('/administration/departments/{id}', { name }, { path: { id: department.id } }),
    );
  }

  protected remove(department: Department): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'administration.departments.delete',
            message: 'administration.departments.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { name: department.name },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          return this.api.delete('/administration/departments/{id}', {
            path: { id: department.id },
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('administration.departments.deleted'));
  }

  private askName(title: string, name: string, save: NameDialogData['save']): void {
    this.dialog
      .open<NameDialog, NameDialogData, true>(
        NameDialog,
        createDialogConfig(
          { title, label: 'administration.departments.name', name, save },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('administration.departments.saved'));
  }

  private handle(successKey: string) {
    return {
      next: () => {
        this.busy.set(false);
        this.notifier.show(successKey);
        // The employee form and the employee filter take their department list from the store.
        this.store.invalidate();
        this.table.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifier.showError(getErrorKey(error));
      },
    };
  }
}
