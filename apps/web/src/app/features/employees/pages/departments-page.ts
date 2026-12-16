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
import { NameDialog, type NameDialogData } from '@app/features/employees/components/name-dialog';
import type { Department } from '@app/features/employees/models/department';
import { DepartmentsStore } from '@app/features/employees/services/departments-store';

interface ListFilter {
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
  /** Raised after a change, so the list loads again. */
  readonly version: number;
}

/** Admin adds, renames and deletes departments (AC-3.01). */
@Component({
  selector: 'app-departments-page',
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

  /** Admin changes the company policies; HR only views them, under "Quy định công ty". */
  protected readonly canEdit = inject(AuthService).user()?.role === 'ADMIN';
  protected readonly policyTabs = POLICY_TABS;
  protected readonly columns = ['name', 'employeeCount', ...(this.canEdit ? ['actions'] : [])];
  protected readonly busy = signal(false);
  protected readonly filter = signal<ListFilter>({ q: '', page: 1, pageSize: 20, version: 0 });
  protected readonly isFiltered = computed(() => this.filter().q.trim() !== '');

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      debounceTime(250),
      switchMap((current) =>
        loadList<Department>(
          this.api.getPage('/departments', {
            query: {
              page: current.page,
              pageSize: current.pageSize,
              q: current.q.trim() === '' ? undefined : current.q.trim(),
            },
          }),
        ),
      ),
      keepRowsWhileLoading<Department>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<Department> },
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
    this.askName('employees.departments.add', '', (name) =>
      this.api.post('/departments', { name }),
    );
  }

  protected rename(department: Department): void {
    this.askName('employees.departments.rename', department.name, (name) =>
      this.api.patch('/departments/{id}', { name }, { path: { id: department.id } }),
    );
  }

  protected remove(department: Department): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'employees.departments.delete',
            message: 'employees.departments.deleteConfirm',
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
          return this.api.delete('/departments/{id}', { path: { id: department.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.departments.deleted'));
  }

  /** Asks for the name and saves it with `save`; the dialog shows the errors of the API. */
  private askName(title: string, name: string, save: NameDialogData['save']): void {
    this.dialog
      .open<NameDialog, NameDialogData, true>(
        NameDialog,
        createDialogConfig(
          { title, label: 'employees.departments.name', name, save },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('employees.departments.saved'));
  }

  private handle(successKey: string) {
    return {
      next: () => {
        this.busy.set(false);
        this.notifier.show(successKey);
        // The employee form and the employee filter take their department list from the store.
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
