import { DatePipe } from '@angular/common';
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
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { type LoadState, keepValueWhileLoading, loadValue } from '@app/core/api/load-state';
import { Breadcrumb } from '@app/shared/components/breadcrumb';
import { MonthNav } from '@app/shared/components/month-nav';
import { StatusChip } from '@app/shared/components/status-chip';
import { AttendanceStatus } from '@app/features/attendance/components/attendance-status';
import { LeaveChip } from '@app/features/attendance/components/leave-chip';
import { LeaveCheckIns } from '@app/features/attendance/components/leave-check-ins';
import { TimesheetPeriod } from '@app/features/attendance/components/timesheet-period';
import { TimesheetTotals } from '@app/features/attendance/components/timesheet-totals';
import {
  type EmployeeTimesheet,
  type TimesheetDay,
  getMonthRange,
  isWorthShowing,
  readMonth,
} from '@app/features/attendance/models/timesheet';
import { AttendanceCorrector } from '@app/features/attendance/services/attendance-corrector';

@Component({
  selector: 'app-employee-timesheet-page',
  imports: [
    AttendanceStatus,
    Breadcrumb,
    DatePipe,
    LeaveCheckIns,
    LeaveChip,
    MatProgressBarModule,
    MatTableModule,
    MonthNav,
    StatusChip,
    TimesheetPeriod,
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
  readonly month = input<string, string | undefined>(readMonth(undefined), {
    transform: readMonth,
  });

  protected readonly columns = ['date', 'shift', 'checkIn', 'checkOut', 'status', 'overtime'];
  protected readonly range = getMonthRange();
  private readonly version = signal(0);

  protected readonly state = toSignal(
    toObservable(
      computed(() => ({
        path: { employeeId: this.employeeId(), month: this.month() },
        version: this.version(),
      })),
    ).pipe(
      switchMap(({ path }) =>
        loadValue<EmployeeTimesheet>(
          this.api.get('/employees/{employeeId}/timesheets/{month}', { path }),
        ),
      ),
      keepValueWhileLoading<EmployeeTimesheet>(),
    ),
    { initialValue: { kind: 'loading' } satisfies LoadState<EmployeeTimesheet> },
  );

  protected readonly days = computed(() => {
    const state = this.state();
    return state.kind === 'loaded' ? state.value.days.filter(isWorthShowing) : [];
  });

  protected openMonth(month: string): void {
    void this.router.navigate(['/timesheets', this.employeeId()], { queryParams: { month } });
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
