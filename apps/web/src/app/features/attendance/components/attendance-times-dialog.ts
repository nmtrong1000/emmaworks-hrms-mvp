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
import { ErrorStateMatcher } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { TimeInput, TimePicker } from '@app/shared/components/time-input';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { required } from '@app/shared/validators';

export interface AttendanceTimes {
  readonly workDate: string;
  readonly startAt: string;
  readonly endAt: string | null;
  readonly reason: string;
}

export interface AttendanceTimesDialogData {
  readonly title: string;
  readonly startLabel: string;
  readonly endLabel: string;
  readonly reasonLabel: string;
  readonly parameters?: Readonly<Record<string, string>>;
  readonly workDate: string;
  readonly fixedDate: boolean;
  readonly maxDate: string | null;
  readonly start: string;
  readonly end: string;
  readonly endRequired: boolean;
  readonly save: (times: AttendanceTimes) => Observable<unknown>;
}

export function toCompanyTime(moment: string | null): string {
  if (moment === null) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(moment));
}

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

@Component({
  selector: 'app-attendance-times-dialog',
  host: { class: 'dialog-medium' },
  imports: [
    Busy,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    ServerError,
    TimeInput,
    TimePicker,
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
            <input
              matInput
              [appTimeInput]="startPicker"
              formControlName="start"
              [errorStateMatcher]="timeErrorState"
            />
            <app-time-picker #startPicker matIconSuffix usualTime="08:00" />
            @if (form.controls.start.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            } @else if (form.controls.start.hasError('time')) {
              <mat-error>{{ 'validation.time' | translate }}</mat-error>
            } @else if (form.hasError('endsBeforeStart')) {
              <mat-error>{{ 'attendance.requests.endsBeforeStart' | translate }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ data.endLabel | translate }}</mat-label>
            <input
              matInput
              [appTimeInput]="endPicker"
              formControlName="end"
              [errorStateMatcher]="timeErrorState"
            />
            <app-time-picker #endPicker matIconSuffix usualTime="17:00" />
            @if (form.controls.end.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            } @else if (form.controls.end.hasError('time')) {
              <mat-error>{{ 'validation.time' | translate }}</mat-error>
            }
          </mat-form-field>
        </div>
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
  styleUrl: './attendance-times-dialog.scss',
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

  /** Both times turn red when their order is wrong; the message is under the start. */
  protected readonly timeErrorState = Object.assign(new ErrorStateMatcher(), {
    isErrorState: (control: AbstractControl | null) =>
      (control !== null && control.invalid && control.touched) ||
      (this.form.hasError('endsBeforeStart') && this.form.controls.end.touched),
  });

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
