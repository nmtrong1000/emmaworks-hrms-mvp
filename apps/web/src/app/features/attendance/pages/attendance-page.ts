import { DatePipe } from '@angular/common';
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
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, filter, map, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import {
  type LoadState,
  keepValueWhileLoading,
  loadValue,
  toLoadState,
} from '@app/core/api/load-state';
import { formatTime, getCompanyToday, shiftMonth } from '@app/core/i18n/date-format';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { createTable, loadRows } from '@app/shared/table-state';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { AttendanceStatus } from '@app/features/attendance/components/attendance-status';
import {
  type AttendanceTimes,
  AttendanceTimesDialog,
  type AttendanceTimesDialogData,
} from '@app/features/attendance/components/attendance-times-dialog';
import { OwnRequests } from '@app/features/attendance/components/own-requests';
import { TimesheetPeriod } from '@app/features/attendance/components/timesheet-period';
import { TimesheetTotals } from '@app/features/attendance/components/timesheet-totals';
import {
  ATTENDANCE_STATUS_OPTIONS,
  type AttendanceDay,
  type AttendanceMonth,
  DAY_SORT_READERS,
  type DayQuery,
} from '@app/features/attendance/models/attendance';
import type { Timesheet } from '@app/features/attendance/models/timesheet';

@Component({
  selector: 'app-attendance-page',
  imports: [
    DataTable,
    TableCell,
    AttendanceStatus,
    Busy,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    OwnRequests,
    TimesheetPeriod,
    TimesheetTotals,
    TranslatePipe,
  ],
  templateUrl: './attendance-page.html',
  styleUrl: './attendance-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendancePage {
  private readonly api = inject(ApiClient);
  private readonly notifier = inject(Notifier);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly errorToast = inject(FormErrorToast);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly currentMonth = getCompanyToday().slice(0, 7);
  protected readonly month = signal(this.currentMonth);
  protected readonly busy = signal(false);
  protected readonly requestsVersion = signal(0);
  private readonly version = signal(0);

  /** Set from the answer of a check-in or check-out, so the card changes without a reload. */
  protected readonly today = signal<LoadState<AttendanceDay>>({ kind: 'loading' });

  private readonly shownMonth = computed(() => ({ month: this.month(), version: this.version() }));

  protected readonly days = toSignal(
    toObservable(this.shownMonth).pipe(
      switchMap(({ month }) =>
        loadValue(
          this.api
            .get('/me/attendance-months/{month}', { path: { month } })
            .pipe(map((value: AttendanceMonth) => [...value.days].reverse())),
        ),
      ),
      keepValueWhileLoading<AttendanceDay[]>(),
    ),
    { initialValue: { kind: 'loading' } satisfies LoadState<AttendanceDay[]> },
  );

  private readonly shownDays = computed(() => {
    const state = this.days();
    return state.kind === 'loaded' ? state.value : [];
  });

  protected readonly table = createTable({
    name: 'own-attendance',
    prefix: 'month',
    columns: [
      {
        key: 'date',
        label: 'attendance.fields.date',
        sort: 'date',
        text: ({ date }: AttendanceDay) => date,
      },
      {
        key: 'checkIn',
        label: 'attendance.fields.checkIn',
        sort: 'checkInAt',
        text: ({ checkInAt }: AttendanceDay) => formatTime(checkInAt),
      },
      {
        key: 'checkOut',
        label: 'attendance.fields.checkOut',
        sort: 'checkOutAt',
        text: ({ checkOutAt }: AttendanceDay) => formatTime(checkOutAt),
      },
      { key: 'status', label: 'attendance.fields.status' },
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
    reloadOn: this.shownDays,
    refresh: () => {
      this.version.update((version) => version + 1);
    },
    load: ({ sort, status }: DayQuery) =>
      loadRows(
        this.shownDays().filter((day) => status?.includes(day.status) ?? true),
        sort,
        DAY_SORT_READERS,
      ),
  });

  protected readonly timesheet = toSignal(
    toObservable(this.shownMonth).pipe(
      switchMap(({ month }) =>
        loadValue<Timesheet>(this.api.get('/me/timesheets/{month}', { path: { month } })),
      ),
      keepValueWhileLoading<Timesheet>(),
    ),
    { initialValue: { kind: 'loading' } satisfies LoadState<Timesheet> },
  );

  constructor() {
    this.loadToday();
  }

  protected readonly isCurrentMonth = computed(() => this.month() === this.currentMonth);

  protected previousMonth(): void {
    this.month.update((month) => shiftMonth(month, -1));
  }

  protected nextMonth(): void {
    if (!this.isCurrentMonth()) {
      this.month.update((month) => shiftMonth(month, 1));
    }
  }

  protected checkIn(): void {
    this.send(this.api.post('/me/attendance/check-in', null), 'attendance.today.checkedIn');
  }

  protected checkOut(): void {
    this.send(this.api.post('/me/attendance/check-out', null), 'attendance.today.checkedOut');
  }

  protected requestCorrection(): void {
    this.openRequestDialog({
      title: 'attendance.requests.newCorrection',
      startLabel: 'attendance.fields.checkIn',
      endLabel: 'attendance.fields.checkOut',
      reasonLabel: 'attendance.requests.reason',
      workDate: getCompanyToday(),
      fixedDate: false,
      maxDate: getCompanyToday(),
      start: '08:30',
      end: '17:30',
      endRequired: false,
      save: (times: AttendanceTimes) =>
        this.api.post('/me/correction-requests', {
          workDate: times.workDate,
          proposedCheckInAt: times.startAt,
          proposedCheckOutAt: times.endAt,
          reason: times.reason,
        }),
    });
  }

  protected requestOvertime(): void {
    this.openRequestDialog({
      title: 'attendance.requests.newOvertime',
      startLabel: 'attendance.requests.start',
      endLabel: 'attendance.requests.end',
      reasonLabel: 'attendance.requests.reason',
      workDate: getCompanyToday(),
      fixedDate: false,
      maxDate: null,
      start: '17:30',
      end: '19:30',
      endRequired: true,
      save: (times: AttendanceTimes) =>
        this.api.post('/me/overtime-requests', { ...times, endAt: times.endAt ?? times.startAt }),
    });
  }

  private openRequestDialog(data: AttendanceTimesDialogData): void {
    this.dialog
      .open<AttendanceTimesDialog, AttendanceTimesDialogData, true>(
        AttendanceTimesDialog,
        createDialogConfig(data, this.injector),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('attendance.requests.sent');
        this.requestsVersion.update((version) => version + 1);
      });
  }

  private send(request: Observable<AttendanceDay>, successKey: string): void {
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (day) => {
        this.busy.set(false);
        this.today.set({ kind: 'loaded', value: day, isLoading: false });
        this.notifier.show(successKey);
        this.version.update((version) => version + 1);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorToast.show(error);
        // The day may have changed meanwhile, such as a check-in from another tab.
        this.loadToday();
        this.version.update((version) => version + 1);
      },
    });
  }

  private loadToday(): void {
    toLoadState(this.api.get('/me/attendance/today'))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => {
        this.today.set(state);
      });
  }
}
