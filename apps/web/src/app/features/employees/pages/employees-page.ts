import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { debounceTime, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { EmptyState } from '@app/shared/components/empty-state';
import { Person } from '@app/shared/components/person';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import { DepartmentsStore } from '@app/features/employees/services/departments-store';
import {
  ACCOUNT_STATUS_TONE,
  type AccountStatus,
  EMPLOYEE_STATUSES,
  EMPLOYEE_STATUS_TONE,
  type EmployeeListItem,
  type EmployeeStatus,
} from '@app/features/employees/models/employee';

interface ListFilter {
  readonly q: string;
  readonly departmentId: string;
  readonly status: EmployeeStatus | '';
  readonly page: number;
  readonly pageSize: number;
}

const DEFAULT_FILTER: ListFilter = {
  q: '',
  departmentId: '',
  status: 'ACTIVE',
  page: 1,
  pageSize: 20,
};

/** HR's list of employee profiles (AC-3.02). */
@Component({
  selector: 'app-employees-page',
  imports: [
    EmptyState,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    Person,
    RouterLink,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './employees-page.html',
  styleUrl: './employees-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeesPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);

  protected readonly statuses = EMPLOYEE_STATUSES;
  protected readonly columns = ['person', 'department', 'position', 'status', 'account'];

  protected readonly departments = inject(DepartmentsStore);
  protected readonly filter = signal<ListFilter>({ ...DEFAULT_FILTER });
  protected readonly isFiltered = computed(() => {
    const { q, departmentId, status } = this.filter();
    return q.trim() !== '' || departmentId !== '' || status !== DEFAULT_FILTER.status;
  });

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      debounceTime(250),
      switchMap((filter) =>
        this.api
          .getPage('/employees', {
            query: {
              page: filter.page,
              pageSize: filter.pageSize,
              q: filter.q.trim() === '' ? undefined : filter.q.trim(),
              departmentId: filter.departmentId === '' ? undefined : filter.departmentId,
              status: filter.status === '' ? undefined : filter.status,
            },
          })
          .pipe((request) => loadList<EmployeeListItem>(request)),
      ),
      keepRowsWhileLoading<EmployeeListItem>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<EmployeeListItem> },
  );

  protected getStatusTone(status: EmployeeStatus): StatusTone {
    return EMPLOYEE_STATUS_TONE[status];
  }

  protected getAccountTone(status: AccountStatus): StatusTone {
    return ACCOUNT_STATUS_TONE[status];
  }

  constructor() {
    // Without departments the filter offers only "All"; the list itself still loads.
    this.departments
      .load()
      .pipe(takeUntilDestroyed())
      .subscribe({ error: () => undefined });
  }

  protected setFilter(change: Partial<Pick<ListFilter, 'q' | 'departmentId' | 'status'>>): void {
    this.filter.update((filter) => ({ ...filter, ...change, page: 1 }));
  }

  protected clearFilters(): void {
    this.filter.set({ ...DEFAULT_FILTER, pageSize: this.filter().pageSize });
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((filter) => ({
      ...filter,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }

  protected open(employee: EmployeeListItem): void {
    void this.router.navigate(['/employees', employee.id]);
  }
}
