import { DAY_HALVES } from '@app/core/api/enums';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { formatDays } from '@app/shared/models/leave-balance';
import { type Observable, catchError, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { LanguageService } from '@app/core/i18n/language';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { required } from '@app/shared/validators';
import {
  type DayHalf,
  type LeaveType,
  describePeriod,
  getMonth,
} from '@app/features/leave/models/leave';

export interface LeaveRequestDialogData {
  readonly types: readonly LeaveType[];
}

interface Period {
  readonly leaveTypeId: string;
  readonly startDate: string;
  readonly startHalf: DayHalf;
  readonly endDate: string;
  readonly endHalf: DayHalf;
}

type DayCount =
  | { readonly kind: 'none' }
  | { readonly kind: 'counted'; readonly days: string; readonly availableAfter: string | null }
  | { readonly kind: 'failed'; readonly errorKey: string };

const INITIAL_DAYCOUNT: DayCount = { kind: 'none' };

const LEAVE_LENGTHS = { HALF: 'HALF', DAY: 'DAY', DAYS: 'DAYS' } as const;
type LeaveLength = keyof typeof LEAVE_LENGTHS;

@Component({
  selector: 'app-leave-request-dialog',
  host: { class: 'dialog-medium' },
  imports: [
    Busy,
    MatButtonModule,
    MatButtonToggleModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'leave.request.title' | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'leave.fields.type' | translate }}</mat-label>
          <mat-select formControlName="leaveTypeId">
            @for (type of data.types; track type.id) {
              <mat-option [value]="type.id">{{ type.name }}</mat-option>
            }
          </mat-select>
          @if (selectedType(); as type) {
            <mat-hint>
              {{ (type.paid ? 'leave.types.paid' : 'leave.types.unpaid') | translate }}
              @if (type.maxDaysPerRequest !== null) {
                ·
                {{
                  'leave.types.maxDays' | translate: { days: formatDays(type.maxDaysPerRequest) }
                }}
              }
            </mat-hint>
          }
          @if (form.controls.leaveTypeId.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.leaveTypeId" />
        </mat-form-field>

        <div class="choice">
          <span class="choice-label" id="leave-length">{{
            'leave.request.length' | translate
          }}</span>
          <mat-button-toggle-group formControlName="length" aria-labelledby="leave-length">
            @for (length of lengthOptions; track length) {
              <mat-button-toggle [value]="length">{{
                'leave.request.lengths.' + length | translate
              }}</mat-button-toggle>
            }
          </mat-button-toggle-group>
        </div>

        @let length = value().length;
        <div class="dates" [class.two]="length === lengths.DAYS">
          <mat-form-field appearance="outline">
            <mat-label>{{
              (length === lengths.DAYS ? 'leave.fields.startDate' : 'leave.fields.date') | translate
            }}</mat-label>
            <input
              matInput
              [matDatepicker]="startPicker"
              [matDatepickerFilter]="dateFilter()"
              [min]="minDate"
              formControlName="startDate"
            />
            <mat-datepicker-toggle matIconSuffix [for]="startPicker" />
            <mat-datepicker #startPicker />
            @if (form.controls.startDate.hasError('matDatepickerParse')) {
              <mat-error>{{ 'validation.date' | translate }}</mat-error>
            } @else if (form.controls.startDate.hasError('matDatepickerFilter')) {
              <mat-error>{{ 'leave.request.notWorkingDay' | translate }}</mat-error>
            } @else if (form.controls.startDate.hasError('matDatepickerMin')) {
              <mat-error>{{ 'leave.request.tooLate' | translate }}</mat-error>
            } @else if (form.controls.startDate.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.startDate" />
          </mat-form-field>
          @if (length === lengths.DAYS) {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'leave.fields.endDate' | translate }}</mat-label>
              <input
                matInput
                [matDatepicker]="endPicker"
                [matDatepickerFilter]="dateFilter()"
                [min]="endMin()"
                formControlName="endDate"
              />
              <mat-datepicker-toggle matIconSuffix [for]="endPicker" />
              <mat-datepicker #endPicker [startAt]="endMin()" />
              @if (form.controls.endDate.hasError('matDatepickerParse')) {
                <mat-error>{{ 'validation.date' | translate }}</mat-error>
              } @else if (form.controls.endDate.hasError('matDatepickerFilter')) {
                <mat-error>{{ 'leave.request.notWorkingDay' | translate }}</mat-error>
              } @else if (form.controls.endDate.hasError('matDatepickerMin')) {
                <mat-error>{{ 'leave.request.endBeforeStart' | translate }}</mat-error>
              } @else if (form.controls.endDate.hasError('required')) {
                <mat-error>{{ 'validation.required' | translate }}</mat-error>
              }
              <mat-error [appServerError]="form.controls.endDate" />
            </mat-form-field>
          }
        </div>

        @if (length === lengths.HALF) {
          <div class="choice">
            <span class="choice-label" id="leave-half">{{ 'leave.request.half' | translate }}</span>
            <mat-button-toggle-group formControlName="half" aria-labelledby="leave-half">
              @for (half of halves; track half) {
                <mat-button-toggle [value]="half">{{
                  'enums.DayHalf.' + half | translate
                }}</mat-button-toggle>
              }
            </mat-button-toggle-group>
          </div>
        } @else if (length === lengths.DAYS) {
          <div class="checks">
            <mat-checkbox formControlName="startAfternoon">
              {{ 'leave.request.startAfternoon' | translate }}
            </mat-checkbox>
            <mat-checkbox formControlName="endMorning">
              {{ 'leave.request.endMorning' | translate }}
            </mat-checkbox>
          </div>
        }

        @let count = dayCount();
        @if (count.kind === 'counted') {
          <div class="summary" aria-live="polite">
            <p>
              {{
                'leave.request.summary'
                  | translate: { days: formatDays(count.days), period: period() }
              }}
            </p>
            @if (count.availableAfter !== null) {
              <p class="muted">
                {{
                  'leave.request.availableAfter'
                    | translate: { days: formatDays(count.availableAfter) }
                }}
              </p>
            }
          </div>
        } @else if (count.kind === 'failed') {
          <p class="summary error" role="alert">{{ count.errorKey | translate }}</p>
        }

        <mat-form-field appearance="outline">
          <mat-label>{{ 'leave.fields.reason' | translate }}</mat-label>
          <textarea matInput formControlName="reason" rows="3" maxlength="500"></textarea>
          @if (form.controls.reason.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.reason" />
        </mat-form-field>
        @if (selectedType()?.attachmentsAllowed) {
          <p class="muted hint">{{ 'leave.request.attachLater' | translate }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ 'leave.request.send' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styleUrl: './leave-request-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveRequestDialog {
  protected readonly data = inject<LeaveRequestDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<LeaveRequestDialog, true>>(MatDialogRef);
  private readonly api = inject(ApiClient);
  private readonly language = inject(LanguageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);
  protected readonly minDate = fromDay(getCompanyToday());

  private readonly closedDays = signal<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
  private readonly loadingMonths = new Set<string>();

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly lengths = LEAVE_LENGTHS;
  protected readonly lengthOptions = Object.values(LEAVE_LENGTHS);
  protected readonly halves = Object.values(DAY_HALVES);
  protected readonly form = this.formBuilder.group({
    leaveTypeId: [this.data.types[0]?.id ?? '', required],
    length: this.formBuilder.control<LeaveLength>(LEAVE_LENGTHS.DAY),
    startDate: this.formBuilder.control<Date | null>(null, required),
    half: this.formBuilder.control<DayHalf>(DAY_HALVES.MORNING),
    endDate: this.formBuilder.control<Date | null>({ value: null, disabled: true }, required),
    startAfternoon: [false],
    endMorning: [false],
    reason: ['', [required, Validators.maxLength(500)]],
  });

  private readonly value = toSignal(
    this.form.valueChanges.pipe(
      startWith(null),
      map(() => this.form.getRawValue()),
    ),
    { requireSync: true },
  );

  protected readonly selectedType = computed(
    () => this.data.types.find((type) => type.id === this.value().leaveTypeId) ?? null,
  );
  protected readonly endMin = computed(() => {
    const start = this.value().startDate ?? this.minDate;
    return new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  });

  protected readonly period = computed(() => {
    // Read for its changes; the period itself comes from the form.
    this.value();
    const period = this.readPeriod();
    return period === null
      ? ''
      : describePeriod(period, (half) => String(this.translate.instant(`enums.DayHalf.${half}`)));
  });

  protected readonly dateFilter = computed(() => {
    const closed = this.closedDays();
    return (date: Date | null): boolean => {
      if (date === null) return true;
      const day = toDay(date);
      const month = getMonth(day);
      const days = closed.get(month);
      if (days === undefined) {
        this.loadMonth(month);
        return true;
      }
      return !days.has(day);
    };
  });

  protected readonly dayCount = toSignal(
    this.form.valueChanges.pipe(
      debounceTime(300),
      map(() => this.readPeriod()),
      switchMap((period) =>
        period === null ? of<DayCount>({ kind: 'none' }) : this.count(period),
      ),
    ),
    { initialValue: INITIAL_DAYCOUNT },
  );

  constructor() {
    const today = getCompanyToday();
    this.loadMonth(getMonth(today));
    this.form.controls.length.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((length) => {
        const endDate = this.form.controls.endDate;
        if (length === LEAVE_LENGTHS.DAYS) {
          endDate.enable();
        } else {
          endDate.disable();
        }
      });
  }

  protected formatDays(value: string): string {
    return formatDays(value, this.language.current());
  }

  protected save(): void {
    const period = this.readPeriod();
    const reason = this.form.controls.reason.value.trim();
    if (this.form.invalid || period === null || reason === '') {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.api
      .post('/me/leave-requests', { ...period, reason })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'leave.fields.' });
        },
      });
  }

  private readPeriod(): Period | null {
    const value = this.form.getRawValue();
    if (value.leaveTypeId === '' || value.startDate === null) {
      return null;
    }
    const startDate = toDay(value.startDate);
    switch (value.length) {
      case LEAVE_LENGTHS.HALF:
        return {
          leaveTypeId: value.leaveTypeId,
          startDate,
          startHalf: value.half,
          endDate: startDate,
          endHalf: value.half,
        };
      case LEAVE_LENGTHS.DAY:
        return {
          leaveTypeId: value.leaveTypeId,
          startDate,
          startHalf: DAY_HALVES.MORNING,
          endDate: startDate,
          endHalf: DAY_HALVES.AFTERNOON,
        };
      case LEAVE_LENGTHS.DAYS:
        return value.endDate === null || toDay(value.endDate) <= startDate
          ? null
          : {
              leaveTypeId: value.leaveTypeId,
              startDate,
              startHalf: value.startAfternoon ? DAY_HALVES.AFTERNOON : DAY_HALVES.MORNING,
              endDate: toDay(value.endDate),
              endHalf: value.endMorning ? DAY_HALVES.MORNING : DAY_HALVES.AFTERNOON,
            };
    }
  }

  private count(period: Period): Observable<DayCount> {
    return this.api.post('/me/leave-day-count', period).pipe(
      map((count): DayCount => ({
        kind: 'counted',
        days: count.days,
        availableAfter: count.availableAfterDays,
      })),
      catchError((error: unknown) =>
        of<DayCount>({ kind: 'failed', errorKey: getErrorKey(error) }),
      ),
    );
  }

  private loadMonth(month: string): void {
    if (this.loadingMonths.has(month)) return;
    this.loadingMonths.add(month);
    this.api
      .get('/administration/calendar-months/{month}', { path: { month } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (calendar) => {
          const closed = new Set(
            calendar.days.filter((day) => !day.working).map((day) => day.date),
          );
          this.closedDays.update((current) => new Map(current).set(month, closed));
        },
        error: () => {
          // The API still refuses a non-working day; let the month be tried again.
          this.loadingMonths.delete(month);
        },
      });
  }
}
