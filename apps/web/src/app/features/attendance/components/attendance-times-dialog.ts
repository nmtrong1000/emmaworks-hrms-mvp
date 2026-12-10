import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { required } from '@app/shared/validators';

/** What the dialog saves: two moments of one company day and the reason or note. */
export interface AttendanceTimes {
  readonly workDate: string;
  readonly startAt: string;
  readonly endAt: string | null;
  readonly reason: string;
}

export interface AttendanceTimesDialogData {
  /** Translation keys of the title, the two times and the reason. */
  readonly title: string;
  readonly startLabel: string;
  readonly endLabel: string;
  readonly reasonLabel: string;
  /** Parameters of the title, such as the employee name. */
  readonly parameters?: Readonly<Record<string, string>>;
  /** The day as `YYYY-MM-DD`; it cannot be changed when `fixedDate` is true. */
  readonly workDate: string;
  readonly fixedDate: boolean;
  /** The last day that may be chosen, or null for none. */
  readonly maxDate: string | null;
  /** The first values as `HH:mm`; an empty end means none. */
  readonly start: string;
  readonly end: string;
  readonly endRequired: boolean;
  readonly save: (times: AttendanceTimes) => Observable<unknown>;
}

/** The time of a moment in Asia/Ho_Chi_Minh as `HH:mm`; empty for none. */
export function toCompanyTime(moment: string | null): string {
  if (moment === null) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(moment));
}

/** A company day and an `HH:mm` time as an ISO moment (Asia/Ho_Chi_Minh is UTC+7 all year). */
function toMoment(day: string, time: string): string {
  return new Date(`${day}T${time}:00+07:00`).toISOString();
}

function endsBeforeStart(group: AbstractControl): ValidationErrors | null {
  const start: unknown = group.get('start')?.value;
  const end: unknown = group.get('end')?.value;
  return typeof start === 'string' && typeof end === 'string' && end !== '' && end <= start
    ? { endsBeforeStart: true }
    : null;
}

/**
 * Asks for a day, two times and a reason: a correction request, overtime or HR's direct
 * correction (BRD 4.2); closes with `true` once saved.
 */
@Component({
  selector: 'app-attendance-times-dialog',
  imports: [
    Busy,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ data.title | translate: data.parameters }}</h2>
      <mat-dialog-content>
        <mat-form-field class="field">
          <mat-label>{{ 'attendance.fields.date' | translate }}</mat-label>
          <input matInput [matDatepicker]="picker" [max]="maxDate" formControlName="workDate" />
          <mat-datepicker-toggle matIconSuffix [for]="picker" />
          <mat-datepicker #picker />
          @if (form.controls.workDate.hasError('matDatepickerParse')) {
            <mat-error>{{ 'validation.date' | translate }}</mat-error>
          } @else if (form.controls.workDate.hasError('matDatepickerMax')) {
            <mat-error>{{ 'attendance.requests.notInFuture' | translate }}</mat-error>
          } @else if (form.controls.workDate.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.workDate" />
        </mat-form-field>
        <div class="times">
          <mat-form-field>
            <mat-label>{{ data.startLabel | translate }}</mat-label>
            <input matInput type="time" formControlName="start" />
            @if (form.controls.start.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ data.endLabel | translate }}</mat-label>
            <input matInput type="time" formControlName="end" />
            @if (form.controls.end.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
          </mat-form-field>
        </div>
        @if (form.hasError('endsBeforeStart') && form.controls.end.touched) {
          <p class="form-error" role="alert">
            {{ 'attendance.requests.endsBeforeStart' | translate }}
          </p>
        }
        <mat-form-field class="field">
          <mat-label>{{ data.reasonLabel | translate }}</mat-label>
          <textarea matInput formControlName="reason" rows="3" maxlength="1000"></textarea>
          @if (form.controls.reason.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.reason" />
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ 'common.actions.save' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .field {
      display: block;
      width: 100%;
      min-width: 280px;
    }
    .times {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .form-error {
      margin: 0 0 12px;
      color: var(--mat-sys-error);
      font: var(--mat-sys-body-small);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceTimesDialog {
  protected readonly data = inject<AttendanceTimesDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<AttendanceTimesDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);
  protected readonly maxDate = this.data.maxDate === null ? null : fromDay(this.data.maxDate);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group(
    {
      workDate: this.formBuilder.control<Date | null>(
        { value: fromDay(this.data.workDate), disabled: this.data.fixedDate },
        required,
      ),
      start: [this.data.start, required],
      end: [this.data.end, this.data.endRequired ? [required] : []],
      reason: ['', [required, Validators.maxLength(1000)]],
    },
    { validators: endsBeforeStart },
  );

  protected save(): void {
    const { workDate, start, end, reason } = this.form.getRawValue();
    if (this.form.invalid || workDate === null || reason.trim() === '') {
      this.form.markAllAsTouched();
      return;
    }
    const day = toDay(workDate);
    this.busy.set(true);
    this.data
      .save({
        workDate: day,
        startAt: toMoment(day, start),
        endAt: end === '' ? null : toMoment(day, end),
        reason: reason.trim(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form });
        },
      });
  }
}
