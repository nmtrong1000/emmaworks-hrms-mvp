import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { required } from '@app/shared/validators';

export interface NameDialogData {
  /** Translation key of the title. */
  readonly title: string;
  /** Translation key of the name field. */
  readonly label: string;
  readonly name: string;
}

/** Asks for the name of a department or position; closes with the trimmed name. */
@Component({
  selector: 'app-name-dialog',
  imports: [
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ data.title | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field class="field" appearance="outline">
          <mat-label>{{ data.label | translate }}</mat-label>
          <input matInput formControlName="name" maxlength="100" cdkFocusInitial />
          @if (form.controls.name.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit">{{ 'common.actions.save' | translate }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .field {
      width: 100%;
      min-width: 280px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NameDialog {
  protected readonly data = inject<NameDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<NameDialog, string>>(MatDialogRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.data.name, [required, Validators.maxLength(100)]],
  });

  protected save(): void {
    const name = this.form.controls.name.value.trim();
    if (name === '') {
      this.form.controls.name.setValue('');
      this.form.markAllAsTouched();
      return;
    }
    this.dialogRef.close(name);
  }
}
