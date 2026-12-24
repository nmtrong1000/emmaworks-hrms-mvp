import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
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
import type { AllowanceType } from '@app/shared/models/allowance-type';
import { required } from '@app/shared/validators';
import {
  ContractTermsFields,
  createTermsGroup,
  readTerms,
} from '@app/features/employees/components/contract-terms-fields';
import { SignedCopyPicker } from '@app/features/employees/components/signed-copy-picker';
import type {
  AppendixForm,
  ChosenSignedCopy,
  ContractAppendix,
  ContractTerms,
  SignedCopySelection,
} from '@app/features/employees/models/contract';

export interface AppendixDialogData {
  /** Translation keys. */
  readonly title: string;
  readonly confirm: string;
  readonly contractNumber: string;
  /** Null for a new appendix, which starts from `terms`. */
  readonly appendix: ContractAppendix | null;
  readonly terms: ContractTerms;
  readonly allowanceTypes: readonly AllowanceType[];
  readonly hasSignedCopy: boolean;
  readonly save: (
    appendix: AppendixForm,
    signedCopy: ChosenSignedCopy | null,
  ) => Observable<unknown>;
}

@Component({
  selector: 'app-appendix-dialog',
  host: { class: 'dialog-large' },
  imports: [
    Busy,
    ContractTermsFields,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    SignedCopyPicker,
    ServerError,
    TranslatePipe,
  ],
  templateUrl: './appendix-dialog.html',
  styleUrl: './appendix-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppendixDialog {
  protected readonly data = inject<AppendixDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<AppendixDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);

  protected readonly busy = signal(false);
  protected readonly signedCopy = signal<SignedCopySelection>({ kind: 'none' });

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    effectiveFrom: this.formBuilder.control<Date | null>(
      this.data.appendix === null ? null : fromDay(this.data.appendix.effectiveFrom),
      required,
    ),
    otherTerms: [this.data.appendix?.otherTerms ?? '', Validators.maxLength(2000)],
    terms: createTermsGroup(this.formBuilder, this.data.terms),
  });

  protected submit(): void {
    const signedCopy = this.signedCopy();
    const value = this.form.getRawValue();
    if (
      this.form.invalid ||
      this.busy() ||
      signedCopy.kind === 'refused' ||
      value.effectiveFrom === null
    ) {
      this.form.markAllAsTouched();
      return;
    }
    const otherTerms = value.otherTerms.trim();
    const appendix: AppendixForm = {
      effectiveFrom: toDay(value.effectiveFrom),
      otherTerms: otherTerms === '' ? null : otherTerms,
      ...readTerms(value.terms),
    };
    this.busy.set(true);
    this.data
      .save(appendix, signedCopy.kind === 'chosen' ? signedCopy.signedCopy : null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, {
            form: this.form,
            labelPrefix: 'employees.contracts.fields.',
          });
        },
      });
  }
}
