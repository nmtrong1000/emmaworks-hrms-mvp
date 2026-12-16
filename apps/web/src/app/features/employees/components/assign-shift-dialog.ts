import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { required } from '@app/shared/validators';
import type { Shift } from '@app/features/employees/models/shift';

export interface AssignShiftDialogData {
  readonly fullName: string;
  readonly shifts: readonly Shift[];
  /** The first day that may be chosen, `YYYY-MM-DD`: today (Open question 4). */
  readonly today: string;
  readonly save: (shiftId: string, effectiveFrom: string) => Observable<unknown>;
}

/** Gives an employee a shift from today or a later date (AC-5.03); closes with `true`. */
@Component({
  selector: 'app-assign-shift-dialog',
  host: { class: 'dialog-small' },
  imports: [
    Busy,
    ServerError,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'employees.employeeShifts.changeTitle' | translate: data }}</h2>
      <mat-dialog-content>
        <mat-form-field class="field" appearance="outline">
          <mat-label>{{ 'employees.fields.shift' | translate }}</mat-label>
          <mat-select formControlName="shiftId">
            @for (shift of data.shifts; track shift.id) {
              <mat-option [value]="shift.id">
                {{ shift.name }} ({{ shift.startTime }}–{{ shift.endTime }})
              </mat-option>
            }
          </mat-select>
          @if (form.controls.shiftId.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.shiftId" />
        </mat-form-field>
        <mat-form-field class="field" appearance="outline">
          <mat-label>{{ 'employees.employeeShifts.effectiveFrom' | translate }}</mat-label>
          <input
            matInput
            [matDatepicker]="picker"
            [min]="minDate"
            formControlName="effectiveFrom"
          />
          <mat-datepicker-toggle matIconSuffix [for]="picker" />
          <mat-datepicker #picker />
          <mat-hint>{{ 'employees.employeeShifts.effectiveFromHint' | translate }}</mat-hint>
          @if (form.controls.effectiveFrom.hasError('matDatepickerParse')) {
            <mat-error>{{ 'validation.date' | translate }}</mat-error>
          } @else if (form.controls.effectiveFrom.hasError('matDatepickerMin')) {
            <mat-error>{{ 'employees.employeeShifts.notInPast' | translate }}</mat-error>
          } @else if (form.controls.effectiveFrom.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.effectiveFrom" />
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
  styleUrl: './assign-shift-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssignShiftDialog {
  protected readonly data = inject<AssignShiftDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<AssignShiftDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);
  protected readonly minDate = fromDay(this.data.today);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    shiftId: ['', required],
    effectiveFrom: this.formBuilder.control<Date | null>(this.minDate, required),
  });

  protected save(): void {
    const { shiftId, effectiveFrom } = this.form.getRawValue();
    if (this.form.invalid || effectiveFrom === null) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save(shiftId, toDay(effectiveFrom))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, {
            form: this.form,
            labelPrefix: 'employees.employeeShifts.',
          });
        },
      });
  }
}
