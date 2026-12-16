import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { Busy } from '@app/shared/directives/busy';
import type { Observable } from 'rxjs';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { required } from '@app/shared/validators';

export interface NameDialogData {
  /** Translation key of the title. */
  readonly title: string;
  /** Translation key of the name field. */
  readonly label: string;
  readonly name: string;
  /** Sends the trimmed name to the API. */
  readonly save: (name: string) => Observable<unknown>;
}

/** Asks for the name of a department or position and saves it; closes with `true` once saved. */
@Component({
  selector: 'app-name-dialog',
  host: { class: 'dialog-small' },
  imports: [
    Busy,
    ServerError,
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
          <mat-error [appServerError]="form.controls.name" />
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
  styleUrl: './name-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NameDialog {
  protected readonly data = inject<NameDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<NameDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly busy = signal(false);
  private readonly errorToast = inject(FormErrorToast);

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
    this.busy.set(true);
    this.data
      .save(name)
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
