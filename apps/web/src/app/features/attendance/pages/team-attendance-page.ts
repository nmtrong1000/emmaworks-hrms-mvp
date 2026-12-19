import { ChangeDetectionStrategy, Component, Injector, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of, switchMap } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import type { components } from '@app/core/api/schema';
import { formatTime, getCompanyToday } from '@app/core/i18n/date-format';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { toRecordOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { Person } from '@app/shared/components/person';
import { AttendanceStatus } from '@app/features/attendance/components/attendance-status';
import { LeaveChip } from '@app/features/attendance/components/leave-chip';
import {
  ATTENDANCE_STATUS_OPTIONS,
  type DailyAttendanceItem,
  formatShift,
} from '@app/features/attendance/models/attendance';
import { AttendanceCorrector } from '@app/features/attendance/services/attendance-corrector';

const OPTIONS_PAGE_SIZE = 100;

type LeaveDay = components['schemas']['LeaveDayDto'];

@Component({
  selector: 'app-team-attendance-page',
  imports: [DataTable, TableCell, AttendanceStatus, LeaveChip, Person, TranslatePipe],
  templateUrl: './team-attendance-page.html',
  styleUrl: './team-attendance-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamAttendancePage {
  private readonly api = inject(ApiClient);
  private readonly injector = inject(Injector);
  private readonly corrector = inject(AttendanceCorrector);

  // Without them the filters have nothing to pick; the list itself still loads.
  private readonly departments = toSignal(
    this.api.getPage('/departments', { query: { pageSize: OPTIONS_PAGE_SIZE } }).pipe(
      map((page) => toRecordOptions(page.items)),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );
  private readonly shifts = toSignal(
    this.api.getPage('/shifts', { query: { pageSize: OPTIONS_PAGE_SIZE } }).pipe(
      map((page) => toRecordOptions(page.items)),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  protected readonly table = createTable({
    name: 'team-attendance',
    columns: [
      { key: 'person', label: 'attendance.fields.employee', sort: 'fullName' },
      {
        key: 'department',
        label: 'attendance.fields.department',
        sort: 'departmentName',
        text: ({ departmentName }: DailyAttendanceItem) => departmentName,
      },
      {
        key: 'shift',
        label: 'attendance.fields.shift',
        sort: 'shiftStartTime',
        text: formatShift,
      },
      {
        key: 'checkIn',
        label: 'attendance.fields.checkIn',
        sort: 'checkInAt',
        text: ({ checkInAt }: DailyAttendanceItem) => formatTime(checkInAt),
      },
      {
        key: 'checkOut',
        label: 'attendance.fields.checkOut',
        sort: 'checkOutAt',
        text: ({ checkOutAt }: DailyAttendanceItem) => formatTime(checkOutAt),
      },
      { key: 'status', label: 'attendance.fields.status' },
    ],
    search: [
      { field: 'fullName', label: 'common.table.fields.fullName' },
      { field: 'employeeCode', label: 'common.table.fields.employeeCode' },
    ],
    filters: [
      {
        kind: 'day',
        key: 'date',
        label: 'attendance.fields.date',
        default: getCompanyToday(),
        max: getCompanyToday(),
      },
      {
        kind: 'values',
        key: 'departmentId',
        label: 'attendance.fields.department',
        options: this.departments,
      },
      {
        kind: 'values',
        key: 'shiftId',
        label: 'attendance.fields.shift',
        options: this.shifts,
      },
      {
        kind: 'values',
        key: 'status',
        label: 'attendance.fields.status',
        options: ATTENDANCE_STATUS_OPTIONS,
      },
    ],
    load: (query: QueryParams<'/attendance-days'>) =>
      this.api.getPage('/attendance-days', { query }),
  });

  protected readonly day = computed(() => this.table.getFilterValues('date')[0]);

  /** Approved leave on the chosen day, by employee; a failure shows no leave. */
  protected readonly leaveByEmployee = toSignal(
    toObservable(this.day).pipe(
      switchMap((date) =>
        this.api.get('/leave-days', { query: { date } }).pipe(
          map((list) => new Map(list.items.map((item) => [item.employeeId, item]))),
          catchError(() => of(new Map<string, LeaveDay>())),
        ),
      ),
    ),
    { initialValue: new Map<string, LeaveDay>() },
  );

  protected canCorrect({ canCorrect }: DailyAttendanceItem): boolean {
    return canCorrect;
  }

  protected correct(item: DailyAttendanceItem): void {
    this.corrector
      .correct({ id: item.employeeId, fullName: item.fullName }, item, this.injector)
      .subscribe(() => {
        this.table.reload();
      });
  }
}
