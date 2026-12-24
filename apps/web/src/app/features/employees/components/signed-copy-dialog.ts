import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { SignedCopyPicker } from '@app/features/employees/components/signed-copy-picker';
import type {
  ChosenSignedCopy,
  SignedCopySelection,
} from '@app/features/employees/models/contract';

export interface SignedCopyDialogData {
  readonly name: string;
  /** Translation key. */
  readonly confirm: string;
  readonly save: (signedCopy: ChosenSignedCopy) => Observable<unknown>;
}

@Component({
  selector: 'app-signed-copy-dialog',
  host: { class: 'dialog-small' },
  imports: [Busy, MatButtonModule, MatDialogModule, SignedCopyPicker, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ 'employees.contracts.signedCopyTitle' | translate: data }}</h2>
    <mat-dialog-content>
      <p class="muted">{{ 'employees.contracts.signedCopyLocks' | translate }}</p>
      <app-signed-copy-picker [busy]="busy()" [(selection)]="selection" />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
        {{ 'common.actions.cancel' | translate }}
      </button>
      <button
        mat-flat-button
        type="button"
        [appBusy]="busy()"
        [disabled]="busy()"
        (click)="upload()"
      >
        {{ data.confirm | translate }}
      </button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignedCopyDialog {
  protected readonly data = inject<SignedCopyDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<SignedCopyDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);

  protected readonly busy = signal(false);
  protected readonly selection = signal<SignedCopySelection>({ kind: 'none' });

  protected upload(): void {
    const selection = this.selection();
    if (selection.kind === 'none') {
      this.selection.set({ kind: 'refused', errorKey: 'validation.required' });
    }
    if (selection.kind !== 'chosen') {
      return;
    }
    this.busy.set(true);
    this.data
      .save(selection.signedCopy)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error);
        },
      });
  }
}
