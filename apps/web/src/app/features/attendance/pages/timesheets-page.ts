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
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of, switchMap } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { type LoadState, keepValueWhileLoading, loadValue } from '@app/core/api/load-state';
import { FileTransfer } from '@app/core/files/file-transfer';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { toRecordOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { MonthNav } from '@app/shared/components/month-nav';
import { Person } from '@app/shared/components/person';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ExportBlockers } from '@app/features/attendance/components/export-blockers';
import { TimesheetPeriod } from '@app/features/attendance/components/timesheet-period';
import {
  LIST_TOTALS,
  type TimesheetMonth,
  getMonthRange,
  readMonth,
  toTimesheetRow,
} from '@app/features/attendance/models/timesheet';

const DEPARTMENT_PAGE_SIZE = 100;

@Component({
  selector: 'app-timesheets-page',
  imports: [
    DataTable,
    TableCell,
    Busy,
    ExportBlockers,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MonthNav,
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
  readonly month = input<string | null, string | undefined>(null, { transform: readMonth });
  /** From the route. */
  readonly currentMonth = input.required<string>();

  protected readonly totals = LIST_TOTALS;
  protected readonly shownMonth = computed(() => this.month() ?? this.currentMonth());
  protected readonly range = computed(() => getMonthRange(this.currentMonth()));
  protected readonly exporting = signal(false);
  private readonly monthVersion = signal(0);
  // Without departments the filter has nothing to pick; the list itself still loads.
  private readonly departments = toSignal(
    this.api
      .getPage('/administration/departments', { query: { pageSize: DEPARTMENT_PAGE_SIZE } })
      .pipe(
        map((page) => toRecordOptions(page.items)),
        catchError(() => of([])),
      ),
    { initialValue: [] },
  );

  protected readonly monthState = toSignal(
    toObservable(computed(() => ({ month: this.shownMonth(), version: this.monthVersion() }))).pipe(
      switchMap(({ month }) =>
        loadValue<TimesheetMonth>(
          this.api.get('/attendance/timesheet-months/{month}', { path: { month } }),
        ),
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

  protected readonly table = createTable({
    name: 'timesheets',
    columns: [
      { key: 'person', label: 'attendance.fields.employee', sort: 'fullName' },
      ...LIST_TOTALS.map((total) => ({
        key: total,
        label: `attendance.timesheet.list.${total}`,
        sort: total,
        numeric: true,
      })),
    ],
    search: 'common.table.search.person',
    filters: [
      {
        kind: 'values',
        key: 'departmentId',
        label: 'attendance.fields.department',
        options: this.departments,
      },
    ],
    reloadOn: this.shownMonth,
    load: (query: Omit<QueryParams<'/attendance/timesheets'>, 'month'>) =>
      this.api
        .getPage('/attendance/timesheets', { query: { ...query, month: this.shownMonth() } })
        .pipe(map((page) => ({ ...page, items: page.items.map(toTimesheetRow) }))),
  });

  protected openMonth(month: string): void {
    void this.router.navigate(['/timesheets'], {
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }

  protected exportMonth(): void {
    this.exporting.set(true);
    this.api
      .post('/reports/timesheet-months/{month}/export', null, {
        path: { month: this.shownMonth() },
      })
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
