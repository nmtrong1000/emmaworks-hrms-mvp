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
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { formatTime } from '@app/core/i18n/date-format';
import { type LoadState, keepValueWhileLoading, loadValue } from '@app/core/api/load-state';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { createTable, loadRows } from '@app/shared/table-state';
import { Breadcrumb } from '@app/shared/components/breadcrumb';
import { MonthNav } from '@app/shared/components/month-nav';
import { StatusChip } from '@app/shared/components/status-chip';
import { AttendanceStatus } from '@app/features/attendance/components/attendance-status';
import { LeaveChip } from '@app/features/attendance/components/leave-chip';
import { LeaveCheckIns } from '@app/features/attendance/components/leave-check-ins';
import { TimesheetTotals } from '@app/features/attendance/components/timesheet-totals';
import {
  ATTENDANCE_STATUS_OPTIONS,
  DAY_SORT_READERS,
  type DayQuery,
  formatShift,
} from '@app/features/attendance/models/attendance';
import {
  type EmployeeTimesheet,
  type TimesheetDay,
  getMonthRange,
  isWorthShowing,
  readMonth,
} from '@app/features/attendance/models/timesheet';
import { AttendanceCorrector } from '@app/features/attendance/services/attendance-corrector';

interface TimesheetDayQuery extends Omit<DayQuery, 'sort'> {
  readonly sort?: DayQuery['sort'] | 'overtimeMinutes' | '-overtimeMinutes';
}

@Component({
  selector: 'app-employee-timesheet-page',
  imports: [
    DataTable,
    TableCell,
    AttendanceStatus,
    Breadcrumb,
    LeaveCheckIns,
    LeaveChip,
    MatProgressBarModule,
    MonthNav,
    StatusChip,
    TimesheetTotals,
    TranslatePipe,
  ],
  templateUrl: './employee-timesheet-page.html',
  styleUrl: './employee-timesheet-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeTimesheetPage {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly corrector = inject(AttendanceCorrector);

  readonly employeeId = input.required<string>();
  readonly month = input<string | null, string | undefined>(null, { transform: readMonth });
  /** From the route. */
  readonly currentMonth = input.required<string>();

  protected readonly shownMonth = computed(() => this.month() ?? this.currentMonth());
  protected readonly range = computed(() => getMonthRange(this.currentMonth()));
  private readonly version = signal(0);

  protected readonly state = toSignal(
    toObservable(
      computed(() => ({
        path: { employeeId: this.employeeId(), month: this.shownMonth() },
        version: this.version(),
      })),
    ).pipe(
      switchMap(({ path }) =>
        loadValue<EmployeeTimesheet>(
          this.api.get('/attendance/timesheets/{employeeId}/{month}', { path }),
        ),
      ),
      keepValueWhileLoading<EmployeeTimesheet>(),
    ),
    { initialValue: { kind: 'loading' } satisfies LoadState<EmployeeTimesheet> },
  );

  private readonly days = computed(() => {
    const state = this.state();
    return state.kind === 'loaded' ? state.value.days.filter(isWorthShowing) : [];
  });

  protected readonly table = createTable({
    name: 'employee-timesheet',
    columns: [
      {
        key: 'date',
        label: 'attendance.fields.date',
        sort: 'date',
        text: ({ date }: TimesheetDay) => date,
      },
      {
        key: 'shift',
        label: 'attendance.fields.shift',
        text: formatShift,
      },
      {
        key: 'checkIn',
        label: 'attendance.fields.checkIn',
        sort: 'checkInAt',
        text: ({ checkInAt }: TimesheetDay) => formatTime(checkInAt),
      },
      {
        key: 'checkOut',
        label: 'attendance.fields.checkOut',
        sort: 'checkOutAt',
        text: ({ checkOutAt }: TimesheetDay) => formatTime(checkOutAt),
      },
      { key: 'status', label: 'attendance.fields.status' },
      {
        key: 'overtime',
        label: 'attendance.timesheet.overtimeMinutes',
        sort: 'overtimeMinutes',
        numeric: true,
        text: ({ overtimeMinutes }: TimesheetDay) => overtimeMinutes,
      },
    ],
    filters: [
      {
        kind: 'values',
        key: 'status',
        label: 'attendance.fields.status',
        options: ATTENDANCE_STATUS_OPTIONS,
      },
    ],
    hasPaging: false,
    reloadOn: this.days,
    refresh: () => {
      this.version.update((version) => version + 1);
    },
    load: ({ sort, status }: TimesheetDayQuery) =>
      loadRows(
        this.days().filter((day) => status?.includes(day.status) ?? true),
        sort,
        {
          ...DAY_SORT_READERS,
          overtimeMinutes: ({ overtimeMinutes }: TimesheetDay) => overtimeMinutes,
        },
      ),
  });

  protected openMonth(month: string): void {
    void this.router.navigate(['/timesheets', this.employeeId()], {
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }

  protected correct({ timesheet }: EmployeeTimesheet, day: TimesheetDay): void {
    this.corrector
      .correct({ id: timesheet.employeeId, fullName: timesheet.fullName }, day, this.injector)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.version.update((version) => version + 1);
      });
  }
}
