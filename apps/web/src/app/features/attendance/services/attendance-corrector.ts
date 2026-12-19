import { Injectable, type Injector, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { type Observable, filter, map, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { formatTime } from '@app/core/i18n/date-format';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import {
  AttendanceTimesDialog,
  type AttendanceTimesDialogData,
} from '@app/features/attendance/components/attendance-times-dialog';
import type { AttendanceDay } from '@app/features/attendance/models/attendance';

/** HR enters the times of a day of an employee. */
@Injectable({ providedIn: 'root' })
export class AttendanceCorrector {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly notifier = inject(Notifier);

  /** Emits once the new times are saved; closing the dialog emits nothing. */
  correct(
    employee: { readonly id: string; readonly fullName: string },
    day: AttendanceDay,
    injector: Injector,
  ): Observable<void> {
    const data: AttendanceTimesDialogData = {
      title: 'attendance.requests.correctTitle',
      parameters: { name: employee.fullName },
      startLabel: 'attendance.fields.checkIn',
      endLabel: 'attendance.fields.checkOut',
      reasonLabel: 'attendance.requests.note',
      workDate: day.date,
      fixedDate: true,
      maxDate: null,
      start: formatTime(day.checkInAt) ?? day.shiftStartTime ?? '',
      end: formatTime(day.checkOutAt) ?? '',
      endRequired: false,
      save: (times) =>
        this.api.put(
          '/employees/{employeeId}/attendance-days/{date}',
          { checkInAt: times.startAt, checkOutAt: times.endAt, note: times.reason },
          { path: { employeeId: employee.id, date: day.date } },
        ),
    };
    return this.dialog
      .open<AttendanceTimesDialog, AttendanceTimesDialogData, true>(
        AttendanceTimesDialog,
        createDialogConfig(data, injector),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        tap(() => {
          this.notifier.show('attendance.requests.corrected');
        }),
        map(() => undefined),
      );
  }
}
