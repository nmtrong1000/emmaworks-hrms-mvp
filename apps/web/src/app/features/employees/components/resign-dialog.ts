import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { toDay } from '@app/core/ui/day-date-adapter';
import { required } from '@app/shared/validators';

export interface ResignDialogData {
  readonly fullName: string;
}

/** Asks for the last working day; closes with it as `YYYY-MM-DD` (BRD 5.6). */
@Component({
  selector: 'app-resign-dialog',
  imports: [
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
          <mat-hint>dd/MM/yyyy</mat-hint>
          @if (form.controls.lastWorkingDay.hasError('matDatepickerParse')) {
            <mat-error>{{ 'validation.date' | translate }}</mat-error>
          } @else if (form.controls.lastWorkingDay.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit">{{ 'employees.resign.confirm' | translate }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .field {
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResignDialog {
  protected readonly data = inject<ResignDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ResignDialog, string>>(MatDialogRef);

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
    this.dialogRef.close(toDay(day));
  }
}
