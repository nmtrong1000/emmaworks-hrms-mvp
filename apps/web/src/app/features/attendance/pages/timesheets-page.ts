import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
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
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { type LoadState, keepValueWhileLoading, loadValue } from '@app/core/api/load-state';
import { FileTransfer } from '@app/core/files/file-transfer';
import { EmptyState } from '@app/shared/components/empty-state';
import { MonthNav } from '@app/shared/components/month-nav';
import { Person } from '@app/shared/components/person';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ExportBlockers } from '@app/features/attendance/components/export-blockers';
import { TimesheetPeriod } from '@app/features/attendance/components/timesheet-period';
import {
  LIST_TOTALS,
  type Timesheet,
  type TimesheetMonth,
  getMonthRange,
  readMonth,
  toTimesheetRow,
} from '@app/features/attendance/models/timesheet';

const DEPARTMENT_PAGE_SIZE = 100;

interface ListFilter {
  readonly departmentId: string;
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
}

@Component({
  selector: 'app-timesheets-page',
  imports: [
    Busy,
    EmptyState,
    ExportBlockers,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    MatTooltipModule,
    MonthNav,
    NgTemplateOutlet,
    Person,
    RouterLink,
    TimesheetPeriod,
    TranslatePipe,
  ],
  templateUrl: './timesheets-page.html',
  styleUrl: './timesheets-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimesheetsPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly files = inject(FileTransfer);
  private readonly errorToast = inject(FormErrorToast);
  private readonly destroyRef = inject(DestroyRef);

  /** From the address, so going back from an employee shows the same month. */
  readonly month = input<string, string | undefined>(readMonth(undefined), {
    transform: readMonth,
  });

  protected readonly totals = LIST_TOTALS;
  protected readonly columns = ['person', ...LIST_TOTALS];
  protected readonly range = getMonthRange();
  protected readonly exporting = signal(false);
  private readonly monthVersion = signal(0);
  protected readonly filter = signal<ListFilter>({
    departmentId: '',
    q: '',
    page: 1,
    pageSize: 50,
  });
  protected readonly isFiltered = computed(
    () => this.filter().departmentId !== '' || this.filter().q.trim() !== '',
  );

  // Without departments the filter offers only "All"; the list itself still loads.
  protected readonly departments = toSignal(
    this.api.getPage('/departments', { query: { pageSize: DEPARTMENT_PAGE_SIZE } }).pipe(
      map((page) => page.items),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  protected readonly monthState = toSignal(
    toObservable(computed(() => ({ month: this.month(), version: this.monthVersion() }))).pipe(
      switchMap(({ month }) =>
        loadValue<TimesheetMonth>(this.api.get('/timesheet-months/{month}', { path: { month } })),
      ),
      keepValueWhileLoading<TimesheetMonth>(),
    ),
    { initialValue: { kind: 'loading' } satisfies LoadState<TimesheetMonth> },
  );
  // Keeps the last answer while another month loads, so the button does not flicker; the API
  // refuses a month that is not ready.
  protected readonly canExport = computed(() => {
    const state = this.monthState();
    return state.kind === 'loaded' && state.value.canExport;
  });

  protected readonly state = toSignal(
    toObservable(computed(() => ({ month: this.month(), filter: this.filter() }))).pipe(
      debounceTime(250),
      switchMap(({ month, filter }) =>
        loadList<Timesheet>(
          this.api.getPage('/timesheets', {
            query: {
              month,
              departmentId: filter.departmentId === '' ? undefined : filter.departmentId,
              q: filter.q.trim() === '' ? undefined : filter.q.trim(),
              page: filter.page,
              pageSize: filter.pageSize,
            },
          }),
        ),
      ),
      keepRowsWhileLoading<Timesheet>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<Timesheet> },
  );
  protected readonly rows = computed(() => {
    const state = this.state();
    return state.kind === 'loaded' ? state.items.map(toTimesheetRow) : [];
  });

  protected openMonth(month: string): void {
    this.filter.update((current) => ({ ...current, page: 1 }));
    void this.router.navigate(['/timesheets'], { queryParams: { month } });
  }

  protected setFilter(change: Partial<Pick<ListFilter, 'departmentId' | 'q'>>): void {
    this.filter.update((current) => ({ ...current, ...change, page: 1 }));
  }

  protected clearFilters(): void {
    this.setFilter({ departmentId: '', q: '' });
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((current) => ({
      ...current,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }

  protected exportMonth(): void {
    this.exporting.set(true);
    this.api
      .post('/timesheet-months/{month}/export', null, { path: { month: this.month() } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ url }) => {
          this.exporting.set(false);
          this.files.download(url);
        },
        error: (error: unknown) => {
          this.exporting.set(false);
          this.errorToast.show(error);
          // A new request may have come in since the page loaded.
          this.monthVersion.update((version) => version + 1);
        },
      });
  }
}
