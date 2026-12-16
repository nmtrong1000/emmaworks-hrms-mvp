import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { Busy } from '@app/shared/directives/busy';
import type { Observable } from 'rxjs';
import { toDay } from '@app/core/ui/day-date-adapter';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { required } from '@app/shared/validators';
import type { Employee } from '@app/features/employees/models/employee';

export interface ResignDialogData {
  readonly fullName: string;
  /** Sets the employee to resigned with this last working day, as `YYYY-MM-DD`. */
  readonly save: (lastWorkingDay: string) => Observable<Employee>;
}

/** Asks for the last working day and saves it; closes with the updated profile. */
@Component({
  selector: 'app-resign-dialog',
  host: { class: 'dialog-small' },
  imports: [
    Busy,
    ServerError,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'employees.resign.title' | translate: data }}</h2>
      <mat-dialog-content>
        <p>{{ 'employees.resign.warning' | translate }}</p>
        <mat-form-field class="field" appearance="outline">
          <mat-label>{{ 'employees.fields.lastWorkingDay' | translate }}</mat-label>
          <input matInput [matDatepicker]="picker" formControlName="lastWorkingDay" />
          <mat-datepicker-toggle matIconSuffix [for]="picker" />
          <mat-datepicker #picker />
          <mat-hint>yyyy-MM-dd</mat-hint>
          @if (form.controls.lastWorkingDay.hasError('matDatepickerParse')) {
            <mat-error>{{ 'validation.date' | translate }}</mat-error>
          } @else if (form.controls.lastWorkingDay.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.lastWorkingDay" />
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ 'employees.resign.confirm' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styleUrl: './resign-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResignDialog {
  protected readonly data = inject<ResignDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ResignDialog, Employee>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly busy = signal(false);
  private readonly errorToast = inject(FormErrorToast);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    lastWorkingDay: this.formBuilder.control<Date | null>(null, required),
  });

  protected save(): void {
    const day = this.form.controls.lastWorkingDay.value;
    if (this.form.invalid || day === null) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save(toDay(day))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (employee) => {
          this.dialogRef.close(employee);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form });
        },
      });
  }
}
