import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { MoneyPipe, readAmount, readShownAmount } from '@app/core/i18n/money';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { listStartPeriods } from '@app/shared/models/pay-period';
import { required, validateAmount } from '@app/shared/validators';
import {
  MAX_DEPENDANTS,
  type SaveTaxInsurance,
  type TaxInsurance,
  findEntry,
} from '@app/features/employees/models/tax-insurance';

export interface TaxInsuranceDialogData {
  /** The label of the button that saves or sends. */
  readonly confirm: string;
  readonly current: TaxInsurance;
  /** The month of the current pay period. */
  readonly currentMonth: string;
  readonly save: (change: SaveTaxInsurance) => Observable<unknown>;
}

@Component({
  selector: 'app-tax-insurance-dialog',
  host: { class: 'dialog-small' },
  imports: [
    Busy,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MoneyPipe,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'employees.taxInsurance.title' | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'employees.taxInsurance.fromMonth' | translate }}</mat-label>
          <mat-select formControlName="fromMonth" (selectionChange)="showEntry()">
            @for (month of months; track month) {
              <mat-option [value]="month">{{ month }}</mat-option>
            }
          </mat-select>
          <mat-error [appServerError]="form.controls.fromMonth" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'employees.taxInsurance.dependants' | translate }}</mat-label>
          <input
            matInput
            type="number"
            min="0"
            [max]="maxDependants"
            step="1"
            formControlName="dependants"
          />
          @if (form.controls.dependants.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          } @else if (form.controls.dependants.invalid) {
            <mat-error>
              {{ 'employees.taxInsurance.dependantsRange' | translate: { max: maxDependants } }}
            </mat-error>
          }
          <mat-error [appServerError]="form.controls.dependants" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'employees.taxInsurance.insuranceSalary' | translate }}</mat-label>
          <input
            matInput
            formControlName="insuranceSalary"
            inputmode="numeric"
            autocomplete="off"
          />
          <span matTextSuffix>₫</span>
          @if (readShownAmount(form.controls.insuranceSalary.value); as amount) {
            <mat-hint>{{ amount | money }}</mat-hint>
          } @else if (data.current.contractInsuranceSalary; as amount) {
            <mat-hint>
              {{
                'employees.taxInsurance.emptyIsContract' | translate: { amount: (amount | money) }
              }}
            </mat-hint>
          } @else {
            <mat-hint>{{ 'employees.taxInsurance.emptyWithoutContract' | translate }}</mat-hint>
          }
          @if (form.controls.insuranceSalary.hasError('amount')) {
            <mat-error>{{ 'validation.amount' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.insuranceSalary" />
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ data.confirm | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxInsuranceDialog {
  protected readonly data = inject<TaxInsuranceDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<TaxInsuranceDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);
  protected readonly maxDependants = MAX_DEPENDANTS;
  protected readonly readShownAmount = readShownAmount;

  protected readonly months = listStartPeriods(
    this.data.current.firstMonth,
    this.data.currentMonth,
  );

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    fromMonth: [
      this.data.current.firstMonth > this.data.currentMonth
        ? this.data.current.firstMonth
        : this.data.currentMonth,
    ],
    dependants: this.formBuilder.control<number | null>(0, [
      required,
      Validators.min(0),
      Validators.max(MAX_DEPENDANTS),
      Validators.pattern(/^\d+$/),
    ]),
    insuranceSalary: ['', validateAmount],
  });

  constructor() {
    this.showEntry();
  }

  /** A field that HR has not typed in shows what the chosen period has now. */
  protected showEntry(): void {
    const { fromMonth, dependants, insuranceSalary } = this.form.controls;
    const entry = findEntry(this.data.current.entries, fromMonth.value);
    if (dependants.pristine) {
      dependants.setValue(entry.dependants);
    }
    if (insuranceSalary.pristine) {
      insuranceSalary.setValue(entry.insuranceSalary ?? '');
    }
  }

  protected save(): void {
    const { fromMonth, dependants, insuranceSalary } = this.form.getRawValue();
    if (this.form.invalid || dependants === null) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save({
        fromMonth,
        dependants,
        insuranceSalary: insuranceSalary === '' ? null : readAmount(insuranceSalary),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'employees.taxInsurance.' });
        },
      });
  }
}
