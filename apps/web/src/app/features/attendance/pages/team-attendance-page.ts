import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, debounceTime, filter, map, of, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import type { components } from '@app/core/api/schema';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { EmptyState } from '@app/shared/components/empty-state';
import { Person } from '@app/shared/components/person';
import { AttendanceStatus } from '@app/features/attendance/components/attendance-status';
import {
  AttendanceTimesDialog,
  type AttendanceTimesDialogData,
  toCompanyTime,
} from '@app/features/attendance/components/attendance-times-dialog';
import {
  ATTENDANCE_STATUSES,
  type AttendanceStatus as Status,
  type DailyAttendanceItem,
} from '@app/features/attendance/models/attendance';

/** Most departments one company has; one page holds them all. */
const DEPARTMENT_PAGE_SIZE = 100;

type LeaveDay = components['schemas']['LeaveDayDto'];

interface ListFilter {
  readonly date: string;
  readonly departmentId: string;
  readonly status: Status | '';
  readonly q: string;
  readonly page: number;
  readonly pageSize: number;
}

/** HR's daily attendance list: one date, all employees or one department (AC-5.08). */
@Component({
  selector: 'app-team-attendance-page',
  imports: [
    AttendanceStatus,
    DatePipe,
    EmptyState,
    FormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    Person,
    TranslatePipe,
  ],
  templateUrl: './team-attendance-page.html',
  styleUrl: './team-attendance-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamAttendancePage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);

  protected readonly columns = [
    'person',
    'department',
    'shift',
    'checkIn',
    'checkOut',
    'status',
    'actions',
  ];
  protected readonly statuses = ATTENDANCE_STATUSES;
  /** The list shows today and earlier days only. */
  protected readonly maxDate = fromDay(getCompanyToday());
  protected readonly filter = signal<ListFilter>({
    date: getCompanyToday(),
    departmentId: '',
    status: '',
    q: '',
    page: 1,
    pageSize: 50,
  });
  protected readonly selectedDate = computed(() => fromDay(this.filter().date));
  protected readonly isFiltered = computed(() => {
    const current = this.filter();
    return current.departmentId !== '' || current.status !== '' || current.q.trim() !== '';
  });

  // Without departments the filter offers only "All"; the list itself still loads.
  protected readonly departments = toSignal(
    this.api.getPage('/departments', { query: { pageSize: DEPARTMENT_PAGE_SIZE } }).pipe(
      map((page) => page.items),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  /** Approved leave on the chosen day, by employee; a failure shows no leave. */
  protected readonly leaveByEmployee = toSignal(
    toObservable(computed(() => this.filter().date)).pipe(
      switchMap((date) =>
        this.api.get('/leave-days', { query: { date } }).pipe(
          map((list) => new Map(list.items.map((item) => [item.employeeId, item]))),
          catchError(() => of(new Map<string, LeaveDay>())),
        ),
      ),
    ),
    { initialValue: new Map<string, LeaveDay>() },
  );

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      debounceTime(250),
      switchMap((current) =>
        loadList<DailyAttendanceItem>(
          this.api.getPage('/attendance-days', {
            query: {
              date: current.date,
              departmentId: current.departmentId === '' ? undefined : current.departmentId,
              status: current.status === '' ? undefined : current.status,
              q: current.q.trim() === '' ? undefined : current.q.trim(),
              page: current.page,
              pageSize: current.pageSize,
            },
          }),
        ),
      ),
      keepRowsWhileLoading<DailyAttendanceItem>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<DailyAttendanceItem> },
  );

  /** "Phép năm · Nghỉ sáng" for an employee on approved leave that day; null otherwise. */
  protected leaveLabel(employeeId: string): { type: string; part: string } | null {
    const leave = this.leaveByEmployee().get(employeeId);
    if (leave === undefined) return null;
    return {
      type: leave.leaveTypeName,
      part: leave.part,
    };
  }

  protected setFilter(change: Partial<Omit<ListFilter, 'page' | 'pageSize'>>): void {
    this.filter.update((current) => ({ ...current, ...change, page: 1 }));
  }

  protected setDate(date: Date | null): void {
    if (date !== null) {
      this.setFilter({ date: toDay(date) });
    }
  }

  protected clearFilters(): void {
    this.setFilter({ departmentId: '', status: '', q: '' });
  }

  protected correct(item: DailyAttendanceItem): void {
    const data: AttendanceTimesDialogData = {
      title: 'attendance.requests.correctTitle',
      parameters: { name: item.fullName },
      startLabel: 'attendance.fields.checkIn',
      endLabel: 'attendance.fields.checkOut',
      reasonLabel: 'attendance.requests.note',
      workDate: item.date,
      fixedDate: true,
      maxDate: null,
      start: toCompanyTime(item.checkInAt) || (item.shiftStartTime ?? ''),
      end: toCompanyTime(item.checkOutAt),
      endRequired: false,
      save: (times) =>
        this.api.put(
          '/employees/{employeeId}/attendance-days/{date}',
          { checkInAt: times.startAt, checkOutAt: times.endAt, note: times.reason },
          { path: { employeeId: item.employeeId, date: item.date } },
        ),
    };
    this.dialog
      .open<AttendanceTimesDialog, AttendanceTimesDialogData, true>(
        AttendanceTimesDialog,
        createDialogConfig(data, this.injector),
      )
      .afterClosed()
      .pipe(filter((saved) => saved === true))
      .subscribe(() => {
        this.notifier.show('attendance.requests.corrected', 3000);
        this.filter.update((current) => ({ ...current }));
      });
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((current) => ({
      ...current,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }
}
