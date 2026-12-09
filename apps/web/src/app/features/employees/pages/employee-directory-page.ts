import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { debounceTime, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { EmptyState } from '@app/shared/components/empty-state';
import { Person } from '@app/shared/components/person';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import {
  ACCOUNT_STATUS_TONE,
  type AccountStatus,
  type EmployeeListItem,
} from '@app/features/employees/models/employee';

/** Admin's list of employees: names, work emails and accounts only (BRD 4.5). */
@Component({
  selector: 'app-employee-directory-page',
  imports: [
    EmptyState,
    FormsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTableModule,
    Person,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './employee-directory-page.html',
  styleUrl: './employee-directory-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeDirectoryPage {
  private readonly api = inject(ApiClient);

  protected readonly columns = ['person', 'account'];
  protected readonly filter = signal({ q: '', page: 1, pageSize: 20 });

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
            },
          })
          .pipe((request) => loadList<EmployeeListItem>(request)),
      ),
      keepRowsWhileLoading<EmployeeListItem>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<EmployeeListItem> },
  );

  protected getAccountTone(status: AccountStatus): StatusTone {
    return ACCOUNT_STATUS_TONE[status];
  }

  protected setSearch(q: string): void {
    this.filter.update((filter) => ({ ...filter, q, page: 1 }));
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((filter) => ({
      ...filter,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }
}
