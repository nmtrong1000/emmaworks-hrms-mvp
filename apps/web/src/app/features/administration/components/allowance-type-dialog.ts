import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { MoneyPipe, readAmount, readShownAmount } from '@app/core/i18n/money';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import type { AllowanceType, SaveAllowanceType } from '@app/shared/models/allowance-type';
import { requiredText, validateAmount } from '@app/shared/validators';

export interface AllowanceTypeDialogData {
  readonly title: string;
  readonly type: AllowanceType | null;
  readonly save: (type: SaveAllowanceType) => Observable<unknown>;
}

@Component({
  selector: 'app-allowance-type-dialog',
  host: { class: 'dialog-small' },
  imports: [
    Busy,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MoneyPipe,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ data.title | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'administration.allowanceTypes.name' | translate }}</mat-label>
          <input matInput formControlName="name" maxlength="100" cdkFocusInitial />
          @if (form.controls.name.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.name" />
        </mat-form-field>
        <mat-checkbox formControlName="inInsuranceSalary">
          {{ 'administration.allowanceTypes.inInsuranceSalary' | translate }}
        </mat-checkbox>
        <mat-checkbox formControlName="taxable">
          {{ 'administration.allowanceTypes.taxable' | translate }}
        </mat-checkbox>
        @if (!form.controls.taxable.value) {
          <mat-form-field appearance="outline">
            <mat-label>{{ 'administration.allowanceTypes.taxFreeLimit' | translate }}</mat-label>
            <input matInput formControlName="taxFreeLimit" inputmode="numeric" autocomplete="off" />
            <span matTextSuffix>₫</span>
            @if (readShownAmount(form.controls.taxFreeLimit.value); as amount) {
              <mat-hint>{{ amount | money }}</mat-hint>
            } @else {
              <mat-hint>{{
                'administration.allowanceTypes.taxFreeLimitHint' | translate
              }}</mat-hint>
            }
            @if (form.controls.taxFreeLimit.hasError('amount')) {
              <mat-error>{{ 'validation.amount' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.taxFreeLimit" />
          </mat-form-field>
        }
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
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AllowanceTypeDialog {
  protected readonly data = inject<AllowanceTypeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<AllowanceTypeDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);
  protected readonly readShownAmount = readShownAmount;

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.data.type?.name ?? '', [requiredText, Validators.maxLength(100)]],
    taxable: [this.data.type?.taxable ?? true],
    taxFreeLimit: [this.data.type?.taxFreeLimit ?? '', validateAmount],
    inInsuranceSalary: [this.data.type?.inInsuranceSalary ?? false],
  });

  protected save(): void {
    const { name, taxable, taxFreeLimit, inInsuranceSalary } = this.form.getRawValue();
    const { controls } = this.form;
    // The limit is hidden while the type is taxable, so what it holds then does not count.
    if (controls.name.invalid || (!taxable && controls.taxFreeLimit.invalid)) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save({
        name: name.trim(),
        taxable,
        taxFreeLimit: taxable || taxFreeLimit === '' ? null : readAmount(taxFreeLimit),
        inInsuranceSalary,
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
