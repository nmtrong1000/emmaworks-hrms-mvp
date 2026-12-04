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
import { Observable, debounceTime, filter, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { NameDialog, type NameDialogData } from '@app/features/employees/components/name-dialog';
import type { Position } from '@app/features/employees/models/position';
import { PositionsStore } from '@app/features/employees/services/positions-store';

interface ListFilter {
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
  /** Raised after a change, so the list loads again. */
  readonly version: number;
}

/** HR adds, renames and deletes positions (AC-3.01). */
@Component({
  selector: 'app-positions-page',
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
    TranslatePipe,
  ],
  templateUrl: './positions-page.html',
  styleUrl: './employees.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PositionsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(PositionsStore);

  protected readonly columns = ['name', 'employeeCount', 'actions'];
  protected readonly busy = signal(false);
  protected readonly filter = signal<ListFilter>({ q: '', page: 1, pageSize: 20, version: 0 });
  protected readonly isFiltered = computed(() => this.filter().q.trim() !== '');

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      debounceTime(250),
      switchMap((current) =>
        loadList<Position>(
          this.api.getPage('/positions', {
            query: {
              page: current.page,
              pageSize: current.pageSize,
              q: current.q.trim() === '' ? undefined : current.q.trim(),
            },
          }),
        ),
      ),
      keepRowsWhileLoading<Position>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<Position> },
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
    this.askName('employees.positions.add', '')
      .pipe(
        switchMap((name) => {
          this.busy.set(true);
          return this.api.post('/positions', { name });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.positions.saved'));
  }

  protected rename(position: Position): void {
    this.askName('employees.positions.rename', position.name)
      .pipe(
        switchMap((name) => {
          this.busy.set(true);
          return this.api.patch('/positions/{id}', { name }, { path: { id: position.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.positions.saved'));
  }

  protected remove(position: Position): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'employees.positions.delete',
            message: 'employees.positions.deleteConfirm',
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
          return this.api.delete('/positions/{id}', { path: { id: position.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.positions.deleted'));
  }

  private askName(title: string, name: string): Observable<string> {
    return this.dialog
      .open<NameDialog, NameDialogData, string>(
        NameDialog,
        createDialogConfig({ title, label: 'employees.positions.name', name }, this.injector),
      )
      .afterClosed()
      .pipe(filter((value): value is string => value !== undefined));
  }

  private handle(successKey: string) {
    return {
      next: () => {
        this.busy.set(false);
        this.notifier.show(successKey);
        // The employee form takes its position list from the store.
        this.store.invalidate();
        this.filter.update((current) => ({ ...current, version: current.version + 1 }));
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifier.show(getErrorKey(error), 5000);
      },
    };
  }
}
