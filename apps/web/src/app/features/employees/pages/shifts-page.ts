import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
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
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '@app/core/auth/auth.service';
import { POLICY_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { debounceTime, filter, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { ShiftDialog, type ShiftDialogData } from '@app/features/employees/components/shift-dialog';
import type { SaveShift, Shift } from '@app/features/employees/models/shift';
import { ShiftsStore } from '@app/features/employees/services/shifts-store';

interface ListFilter {
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
  /** Raised after a change, so the list loads again. */
  readonly version: number;
}

/** Admin adds, changes and deletes shifts (AC-5.02). */
@Component({
  selector: 'app-shifts-page',
  imports: [
    EmptyState,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTableModule,
    NgTemplateOutlet,
    PageTabs,
    TranslatePipe,
  ],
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

  /** Admin changes the company policies; HR only views them, under "Quy định công ty". */
  protected readonly canEdit = inject(AuthService).user()?.role === 'ADMIN';
  protected readonly policyTabs = POLICY_TABS;
  protected readonly columns = [
    'name',
    'time',
    'employeeCount',
    ...(this.canEdit ? ['actions'] : []),
  ];
  protected readonly busy = signal(false);
  protected readonly filter = signal<ListFilter>({ q: '', page: 1, pageSize: 20, version: 0 });
  protected readonly isFiltered = computed(() => this.filter().q.trim() !== '');

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      debounceTime(250),
      switchMap((current) =>
        loadList<Shift>(
          this.api.getPage('/shifts', {
            query: {
              page: current.page,
              pageSize: current.pageSize,
              q: current.q.trim() === '' ? undefined : current.q.trim(),
            },
          }),
        ),
      ),
      keepRowsWhileLoading<Shift>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<Shift> },
  );

  protected setSearch(q: string): void {
    this.filter.update((current) => ({ ...current, q, page: 1 }));
  }

  protected clearSearch(): void {
    this.setSearch('');
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((current) => ({
      ...current,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }

  protected add(): void {
    this.askShift(
      'employees.shifts.add',
      { name: '', startTime: '08:00', endTime: '17:00' },
      (shift) => this.api.post('/shifts', shift),
    );
  }

  protected edit(shift: Shift): void {
    this.askShift('employees.shifts.edit', shift, (changed) =>
      this.api.patch('/shifts/{id}', changed, { path: { id: shift.id } }),
    );
  }

  protected remove(shift: Shift): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'employees.shifts.delete',
            message: 'employees.shifts.deleteConfirm',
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
          return this.api.delete('/shifts/{id}', { path: { id: shift.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.shifts.deleted'));
  }

  /** Asks for the name and times and saves them with `save`; the dialog shows the API's errors. */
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
      .subscribe(this.handle('employees.shifts.saved'));
  }

  private handle(successKey: string) {
    return {
      next: () => {
        this.busy.set(false);
        this.notifier.show(successKey);
        // The employee form and the change of shift take the shifts from the store.
        this.store.invalidate();
        this.filter.update((current) => ({ ...current, version: current.version + 1 }));
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifier.showError(getErrorKey(error));
      },
    };
  }
}
