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
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { TimeInput, TimePicker } from '@app/shared/components/time-input';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { required } from '@app/shared/validators';
import { type SaveShift, TIME_PATTERN } from '@app/shared/models/shift';

export interface ShiftDialogData {
  readonly title: string;
  readonly shift: SaveShift;
  readonly save: (shift: SaveShift) => Observable<unknown>;
}

/** A shift ends after it starts, on the same day. `HH:mm` strings compare in order. */
function endsAfterStart(group: AbstractControl): ValidationErrors | null {
  const startTime: unknown = group.get('startTime')?.value;
  const endTime: unknown = group.get('endTime')?.value;
  if (typeof startTime !== 'string' || typeof endTime !== 'string') {
    return null;
  }
  return TIME_PATTERN.test(startTime) && TIME_PATTERN.test(endTime) && endTime <= startTime
    ? { endsBeforeStart: true }
    : null;
}

@Component({
  selector: 'app-shift-dialog',
  host: { class: 'dialog-medium' },
  imports: [
    Busy,
    ServerError,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    TimeInput,
    TimePicker,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ data.title | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field class="field" appearance="outline">
          <mat-label>{{ 'administration.shifts.name' | translate }}</mat-label>
          <input matInput formControlName="name" maxlength="100" cdkFocusInitial />
          @if (form.controls.name.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.name" />
        </mat-form-field>
        <div class="times">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'administration.shifts.startTime' | translate }}</mat-label>
            <input
              matInput
              [appTimeInput]="startPicker"
              formControlName="startTime"
              [errorStateMatcher]="timeErrorState"
            />
            <app-time-picker #startPicker matIconSuffix usualTime="08:00" />
            @if (form.controls.startTime.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            } @else if (form.controls.startTime.hasError('time')) {
              <mat-error>{{ 'validation.time' | translate }}</mat-error>
            } @else if (form.hasError('endsBeforeStart')) {
              <mat-error>{{ 'administration.shifts.endsBeforeStart' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.startTime" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>{{ 'administration.shifts.endTime' | translate }}</mat-label>
            <input
              matInput
              [appTimeInput]="endPicker"
              formControlName="endTime"
              [errorStateMatcher]="timeErrorState"
            />
            <app-time-picker #endPicker matIconSuffix usualTime="17:00" />
            @if (form.controls.endTime.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            } @else if (form.controls.endTime.hasError('time')) {
              <mat-error>{{ 'validation.time' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.endTime" />
          </mat-form-field>
        </div>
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
  styleUrl: './shift-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShiftDialog {
  protected readonly data = inject<ShiftDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ShiftDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      name: [this.data.shift.name, [required, Validators.maxLength(100)]],
      startTime: [this.data.shift.startTime, [required, Validators.pattern(TIME_PATTERN)]],
      endTime: [this.data.shift.endTime, [required, Validators.pattern(TIME_PATTERN)]],
    },
    { validators: endsAfterStart },
  );

  /** Both times turn red when their order is wrong; the message is under the start. */
  protected readonly timeErrorState = Object.assign(new ErrorStateMatcher(), {
    isErrorState: (control: AbstractControl | null) =>
      (control !== null && control.invalid && control.touched) ||
      (this.form.hasError('endsBeforeStart') && this.form.controls.endTime.touched),
  });

  protected save(): void {
    const value = this.form.getRawValue();
    const name = value.name.trim();
    if (this.form.invalid || name === '') {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save({ ...value, name })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'administration.shifts.' });
        },
      });
  }
}
