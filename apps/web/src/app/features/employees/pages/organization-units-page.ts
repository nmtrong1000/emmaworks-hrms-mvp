import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  input,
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
import type { OrganizationUnit } from '@app/features/employees/models/employee';
import { OrganizationStore } from '@app/features/employees/services/organization-store';

/** Which list the page shows; set by the route (employees.routes.ts). */
export type UnitKind = 'departments' | 'positions';

interface UnitFilter {
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
  /** Raised after a change, so the list loads again. */
  readonly version: number;
}

/** HR adds, renames and deletes departments or positions (AC-3.01). */
@Component({
  selector: 'app-organization-units-page',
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
  templateUrl: './organization-units-page.html',
  styleUrl: './employees.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationUnitsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly store = inject(OrganizationStore);

  /** Route data. */
  readonly kind = input.required<UnitKind>();

  protected readonly columns = ['name', 'employeeCount', 'actions'];
  protected readonly busy = signal(false);
  protected readonly filter = signal<UnitFilter>({ q: '', page: 1, pageSize: 20, version: 0 });
  protected readonly isFiltered = computed(() => this.filter().q.trim() !== '');

  protected readonly state = toSignal(
    toObservable(computed(() => ({ kind: this.kind(), filter: this.filter() }))).pipe(
      debounceTime(250),
      switchMap(({ kind, filter: current }) => {
        const query = {
          page: current.page,
          pageSize: current.pageSize,
          q: current.q.trim() === '' ? undefined : current.q.trim(),
        };
        return loadList<OrganizationUnit>(
          kind === 'departments'
            ? this.api.getPage('/departments', { query })
            : this.api.getPage('/positions', { query }),
        );
      }),
      keepRowsWhileLoading<OrganizationUnit>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<OrganizationUnit> },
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
    this.askName(`employees.organization.${this.kind()}.add`, '')
      .pipe(
        switchMap((name) => this.saveUnit(null, name)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.organization.saved'));
  }

  protected rename(unit: OrganizationUnit): void {
    this.askName(`employees.organization.${this.kind()}.rename`, unit.name)
      .pipe(
        switchMap((name) => this.saveUnit(unit.id, name)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.organization.saved'));
  }

  protected remove(unit: OrganizationUnit): void {
    const kind = this.kind();
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: `employees.organization.${kind}.delete`,
            message: 'employees.organization.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { name: unit.name },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          return kind === 'departments'
            ? this.api.delete('/departments/{id}', { path: { id: unit.id } })
            : this.api.delete('/positions/{id}', { path: { id: unit.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.organization.deleted'));
  }

  private askName(title: string, name: string): Observable<string> {
    return this.dialog
      .open<NameDialog, NameDialogData, string>(
        NameDialog,
        createDialogConfig({ title, name }, this.injector),
      )
      .afterClosed()
      .pipe(filter((value): value is string => value !== undefined));
  }

  private saveUnit(id: string | null, name: string): Observable<unknown> {
    this.busy.set(true);
    if (this.kind() === 'departments') {
      return id === null
        ? this.api.post('/departments', { name })
        : this.api.patch('/departments/{id}', { name }, { path: { id } });
    }
    return id === null
      ? this.api.post('/positions', { name })
      : this.api.patch('/positions/{id}', { name }, { path: { id } });
  }

  private handle(successKey: string) {
    return {
      next: () => {
        this.busy.set(false);
        this.notifier.show(successKey);
        // The form's department and position lists come from the store.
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
