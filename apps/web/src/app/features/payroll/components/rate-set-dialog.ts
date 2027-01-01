import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { MoneyPipe, readAmount, readShownAmount } from '@app/core/i18n/money';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { required } from '@app/shared/validators';
import {
  EMPLOYEE_RATES,
  EMPLOYER_RATES,
  MAX_BRACKETS,
  type RateSet,
  type SaveRateSet,
  findBracketOutOfOrder,
  readRate,
  validateAmountOrZero,
  validateRate,
} from '@app/features/payroll/models/rate-set';

export interface RateSetDialogData {
  readonly title: string;
  /** The values the form starts with; without them it is empty. */
  readonly values: RateSet | null;
  readonly effectiveFrom: string | null;
  readonly save: (set: SaveRateSet) => Observable<unknown>;
}

@Component({
  selector: 'app-rate-set-dialog',
  host: { class: 'dialog-large' },
  imports: [
    Busy,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MoneyPipe,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  templateUrl: './rate-set-dialog.html',
  styleUrl: './rate-set-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RateSetDialog {
  protected readonly data = inject<RateSetDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<RateSetDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);

  protected readonly employeeRates = EMPLOYEE_RATES;
  protected readonly employerRates = EMPLOYER_RATES;
  protected readonly caps = ['socialHealthCap', 'unemploymentCap'] as const;
  protected readonly deductions = ['personalDeduction', 'dependantDeduction'] as const;
  protected readonly maxBrackets = MAX_BRACKETS;
  protected readonly readShownAmount = readShownAmount;

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    effectiveFrom: this.formBuilder.control<Date | null>(
      this.data.effectiveFrom === null ? null : fromDay(this.data.effectiveFrom),
      required,
    ),
    employeeSocialRate: this.createRate(this.data.values?.employeeSocialRate),
    employeeHealthRate: this.createRate(this.data.values?.employeeHealthRate),
    employeeUnemploymentRate: this.createRate(this.data.values?.employeeUnemploymentRate),
    employerSocialRate: this.createRate(this.data.values?.employerSocialRate),
    employerHealthRate: this.createRate(this.data.values?.employerHealthRate),
    employerUnemploymentRate: this.createRate(this.data.values?.employerUnemploymentRate),
    unionFeeRate: this.createRate(this.data.values?.unionFeeRate),
    socialHealthCap: this.createAmount(this.data.values?.socialHealthCap),
    unemploymentCap: this.createAmount(this.data.values?.unemploymentCap),
    personalDeduction: this.createAmount(this.data.values?.personalDeduction),
    dependantDeduction: this.createAmount(this.data.values?.dependantDeduction),
    taxBrackets: this.formBuilder.array(
      (this.data.values?.taxBrackets ?? [{ upTo: null, rate: '' }]).map(({ upTo, rate }) =>
        this.createBracket(upTo, rate),
      ),
    ),
    flatTaxRate: this.createRate(this.data.values?.flatTaxRate),
    flatTaxThreshold: this.createAmount(this.data.values?.flatTaxThreshold),
  });

  protected get brackets() {
    return this.form.controls.taxBrackets;
  }

  /** The last bracket has no upper end, so a new one goes before it. */
  protected addBracket(): void {
    this.brackets.insert(this.brackets.length - 1, this.createBracket('', ''));
  }

  protected removeBracket(index: number): void {
    this.brackets.removeAt(index);
  }

  protected save(): void {
    this.checkBracketOrder();
    const value = this.form.getRawValue();
    if (this.form.invalid || value.effectiveFrom === null) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save({
        effectiveFrom: toDay(value.effectiveFrom),
        employeeSocialRate: readRate(value.employeeSocialRate),
        employeeHealthRate: readRate(value.employeeHealthRate),
        employeeUnemploymentRate: readRate(value.employeeUnemploymentRate),
        employerSocialRate: readRate(value.employerSocialRate),
        employerHealthRate: readRate(value.employerHealthRate),
        employerUnemploymentRate: readRate(value.employerUnemploymentRate),
        unionFeeRate: readRate(value.unionFeeRate),
        socialHealthCap: readAmount(value.socialHealthCap),
        unemploymentCap: readAmount(value.unemploymentCap),
        personalDeduction: readAmount(value.personalDeduction),
        dependantDeduction: readAmount(value.dependantDeduction),
        taxBrackets: value.taxBrackets.map(({ upTo, rate }, index) => ({
          upTo: index === value.taxBrackets.length - 1 ? null : readAmount(upTo),
          rate: readRate(rate),
        })),
        flatTaxRate: readRate(value.flatTaxRate),
        flatTaxThreshold: readAmount(value.flatTaxThreshold),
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

  /** Marks the first bracket that does not rise; the mark of an earlier try goes away first. */
  private checkBracketOrder(): void {
    const ends = this.brackets.controls.slice(0, -1).map(({ controls }) => controls.upTo);
    for (const end of ends) {
      end.updateValueAndValidity();
    }
    if (ends.every((end) => end.valid)) {
      const wrong = findBracketOutOfOrder(ends.map((end) => end.value));
      if (wrong !== -1) {
        ends[wrong].setErrors({ order: true });
      }
    }
  }

  private createRate(value = '') {
    return this.formBuilder.control(value, [required, validateRate]);
  }

  private createAmount(value = '') {
    return this.formBuilder.control(value, [required, validateAmountOrZero]);
  }

  private createBracket(upTo: string | null, rate: string) {
    return this.formBuilder.group({
      // Null is the last bracket, which shows no field for it.
      upTo: this.formBuilder.control(
        upTo ?? '',
        upTo === null ? [] : [required, validateAmountOrZero],
      ),
      rate: this.createRate(rate),
    });
  }
}
