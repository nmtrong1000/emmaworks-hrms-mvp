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
import type { Position } from '@app/shared/models/position';
import { PositionsStore } from '@app/shared/services/positions-store';

@Component({
  selector: 'app-positions-page',
  imports: [DataTable, MatButtonModule, MatIconModule, PageTabs, TableCell, TranslatePipe],
  templateUrl: './positions-page.html',
  styleUrl: './positions-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PositionsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(PositionsStore);

  protected readonly canEdit = inject(AuthService).user()?.role === ROLES.ADMIN;
  protected readonly policyTabs = POLICY_TABS;
  protected readonly busy = signal(false);
  protected readonly table = createTable({
    name: 'positions',
    columns: [
      { key: 'name', label: 'administration.positions.name', sort: 'name' },
      {
        key: 'employeeCount',
        label: 'administration.positions.employeeCountHeader',
        sort: 'employeeCount',
        numeric: true,
        text: ({ employeeCount }: Position) => employeeCount,
      },
      ...(this.canEdit ? [{ key: 'actions', label: 'common.actions.label' }] : []),
    ],
    search: 'common.table.search.name',
    load: (query: QueryParams<'/administration/positions'>) =>
      this.api.getPage('/administration/positions', { query }),
  });

  protected add(): void {
    this.askName('administration.positions.add', '', (name) =>
      this.api.post('/administration/positions', { name }),
    );
  }

  protected rename(position: Position): void {
    this.askName('administration.positions.rename', position.name, (name) =>
      this.api.patch('/administration/positions/{id}', { name }, { path: { id: position.id } }),
    );
  }

  protected remove(position: Position): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'administration.positions.delete',
            message: 'administration.positions.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { name: position.name },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          return this.api.delete('/administration/positions/{id}', { path: { id: position.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('administration.positions.deleted'));
  }

  private askName(title: string, name: string, save: NameDialogData['save']): void {
    this.dialog
      .open<NameDialog, NameDialogData, true>(
        NameDialog,
        createDialogConfig(
          { title, label: 'administration.positions.name', name, save },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('administration.positions.saved'));
  }

  private handle(successKey: string) {
    return {
      next: () => {
        this.busy.set(false);
        this.notifier.show(successKey);
        // The employee form takes its position list from the store.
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
