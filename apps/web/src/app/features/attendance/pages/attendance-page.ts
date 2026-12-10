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
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, catchError, filter, map, of, scan, startWith, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { AttendanceStatus } from '@app/features/attendance/components/attendance-status';
import {
  type AttendanceTimes,
  AttendanceTimesDialog,
  type AttendanceTimesDialogData,
} from '@app/features/attendance/components/attendance-times-dialog';
import { OwnRequests } from '@app/features/attendance/components/own-requests';
import {
  type AttendanceDay,
  type AttendanceMonth,
  shiftMonth,
} from '@app/features/attendance/models/attendance';

/** `isLoading` is true while a newer value is on its way and the older one stays on screen. */
type Loaded<T> =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly value: T; readonly isLoading: boolean }
  | { readonly kind: 'failed'; readonly errorKey: string };

/** One request as states: loaded or failed, without the loading state. */
function request<T>(source: Observable<T>): Observable<Loaded<T>> {
  return source.pipe(
    map((value): Loaded<T> => ({ kind: 'loaded', value, isLoading: false })),
    catchError((error: unknown) => of<Loaded<T>>({ kind: 'failed', errorKey: getErrorKey(error) })),
  );
}

/**
 * "Chấm công": check in and out, the user's days of a month (AC-5.04, AC-5.09), and their
 * correction and overtime requests (BRD 4.2).
 */
@Component({
  selector: 'app-attendance-page',
  imports: [
    AttendanceStatus,
    Busy,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatTableModule,
    OwnRequests,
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

  protected readonly columns = ['date', 'checkIn', 'checkOut', 'status'];
  protected readonly currentMonth = getCompanyToday().slice(0, 7);
  protected readonly month = signal(this.currentMonth);
  protected readonly busy = signal(false);
  /** Raised after a request is sent, so "Yêu cầu của tôi" loads again. */
  protected readonly requestsVersion = signal(0);
  /** Raised after a check-in or check-out, so the month loads again. */
  private readonly version = signal(0);

  /** Set from the answer of a check-in or check-out, so the card changes without a reload. */
  protected readonly today = signal<Loaded<AttendanceDay>>({ kind: 'loading' });

  // The rows stay on screen while the month loads again, so the page does not jump.
  protected readonly days = toSignal(
    toObservable(computed(() => ({ month: this.month(), version: this.version() }))).pipe(
      switchMap(({ month }) =>
        request(
          this.api
            .get('/me/attendance-months/{month}', { path: { month } })
            .pipe(map((value: AttendanceMonth) => [...value.days].reverse())),
        ).pipe(startWith<Loaded<AttendanceDay[]>>({ kind: 'loading' })),
      ),
      scan(
        (
          previous: Loaded<AttendanceDay[]>,
          next: Loaded<AttendanceDay[]>,
        ): Loaded<AttendanceDay[]> =>
          next.kind === 'loading' && previous.kind === 'loaded'
            ? { ...previous, isLoading: true }
            : next,
        { kind: 'loading' },
      ),
    ),
    { initialValue: { kind: 'loading' } satisfies Loaded<AttendanceDay[]> },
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

  /** A correction of a past day or today (Decisions). */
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

  /** Overtime of any day, also in advance (Decisions). */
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
        this.notifier.show('attendance.requests.sent', 3000);
        this.requestsVersion.update((version) => version + 1);
      });
  }

  private send(request: Observable<AttendanceDay>, successKey: string): void {
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (day) => {
        this.busy.set(false);
        this.today.set({ kind: 'loaded', value: day, isLoading: false });
        this.notifier.show(successKey, 3000);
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

  /** Loads today; the card on screen stays until the answer arrives. */
  private loadToday(): void {
    request(this.api.get('/me/attendance/today'))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => {
        this.today.set(state);
      });
  }
}
