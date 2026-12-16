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

export interface RejectDialogData {
  readonly name: string;
  /** Translation key of a hint under the reason, such as who gets it. */
  readonly hint?: string;
  /** Rejects the request with this reason. */
  readonly save: (reason: string) => Observable<unknown>;
}

/** Asks for the reason of a rejection and rejects the request; closes with `true` once rejected. */
@Component({
  selector: 'app-reject-dialog',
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
      <h2 mat-dialog-title>{{ 'common.approvals.rejectTitle' | translate: data }}</h2>
      <mat-dialog-content>
        <mat-form-field class="field">
          <mat-label>{{ 'common.approvals.reason' | translate }}</mat-label>
          <textarea matInput formControlName="reason" rows="3" maxlength="500"></textarea>
          @if (data.hint) {
            <mat-hint>{{ data.hint | translate }}</mat-hint>
          }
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
          {{ 'common.approvals.reject' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styleUrl: './reject-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RejectDialog {
  protected readonly data = inject<RejectDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<RejectDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly busy = signal(false);
  private readonly errorToast = inject(FormErrorToast);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    reason: ['', [required, Validators.maxLength(500)]],
  });

  protected save(): void {
    const reason = this.form.controls.reason.value.trim();
    if (this.form.invalid || reason === '') {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save(reason)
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
