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
  ShiftDialog,
  type ShiftDialogData,
} from '@app/features/administration/components/shift-dialog';
import type { SaveShift, Shift } from '@app/shared/models/shift';
import { ShiftsStore } from '@app/shared/services/shifts-store';

@Component({
  selector: 'app-shifts-page',
  imports: [DataTable, MatButtonModule, MatIconModule, PageTabs, TableCell, TranslatePipe],
  templateUrl: './shifts-page.html',
  styleUrl: './shifts-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShiftsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(ShiftsStore);

  protected readonly canEdit = inject(AuthService).user()?.role === ROLES.ADMIN;
  protected readonly policyTabs = POLICY_TABS;
  protected readonly busy = signal(false);
  protected readonly table = createTable({
    name: 'shifts',
    columns: [
      { key: 'name', label: 'administration.shifts.name', sort: 'name' },
      {
        key: 'time',
        label: 'administration.shifts.time',
        sort: 'startTime',
        text: ({ startTime, endTime }: Shift) => `${startTime}–${endTime}`,
      },
      {
        key: 'employeeCount',
        label: 'administration.shifts.employeeCountHeader',
        sort: 'employeeCount',
        numeric: true,
        text: ({ employeeCount }: Shift) => employeeCount,
      },
      ...(this.canEdit ? [{ key: 'actions', label: 'common.actions.label' }] : []),
    ],
    search: 'common.table.search.name',
    load: (query: QueryParams<'/administration/shifts'>) =>
      this.api.getPage('/administration/shifts', { query }),
  });

  protected add(): void {
    this.askShift(
      'administration.shifts.add',
      { name: '', startTime: '08:00', endTime: '17:00' },
      (shift) => this.api.post('/administration/shifts', shift),
    );
  }

  protected edit(shift: Shift): void {
    this.askShift('administration.shifts.edit', shift, (changed) =>
      this.api.patch('/administration/shifts/{id}', changed, { path: { id: shift.id } }),
    );
  }

  protected remove(shift: Shift): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'administration.shifts.delete',
            message: 'administration.shifts.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { name: shift.name },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          return this.api.delete('/administration/shifts/{id}', { path: { id: shift.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('administration.shifts.deleted'));
  }

  private askShift(title: string, shift: SaveShift, save: ShiftDialogData['save']): void {
    this.dialog
      .open<ShiftDialog, ShiftDialogData, true>(
        ShiftDialog,
        createDialogConfig(
          {
            title,
            shift: { name: shift.name, startTime: shift.startTime, endTime: shift.endTime },
            save,
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('administration.shifts.saved'));
  }

  private handle(successKey: string) {
    return {
      next: () => {
        this.busy.set(false);
        this.notifier.show(successKey);
        // The employee form and the change of shift take the shifts from the store.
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
