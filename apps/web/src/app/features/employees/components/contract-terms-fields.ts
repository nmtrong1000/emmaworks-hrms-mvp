import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { MoneyPipe } from '@app/core/i18n/money';
import { ServerError } from '@app/shared/directives/server-error';
import type { AllowanceType } from '@app/shared/models/allowance-type';
import { PositionsStore } from '@app/shared/services/positions-store';
import { required } from '@app/shared/validators';
import {
  type ContractTerms,
  type SaveContractTerms,
  readAmount,
  validateAmount,
} from '@app/features/employees/models/contract';

function createAllowanceGroup(formBuilder: NonNullableFormBuilder, typeId = '', amount = '') {
  return formBuilder.group({
    allowanceTypeId: [typeId, required],
    amount: [amount, [required, validateAmount]],
  });
}

export function createTermsGroup(formBuilder: NonNullableFormBuilder, terms: ContractTerms | null) {
  return formBuilder.group({
    jobTitle: [terms?.jobTitle ?? '', required],
    salary: [terms?.salary ?? '', [required, validateAmount]],
    allowances: formBuilder.array(
      (terms?.allowances ?? []).map(({ allowanceTypeId, amount }) =>
        createAllowanceGroup(formBuilder, allowanceTypeId, amount),
      ),
    ),
  });
}

export type TermsGroup = ReturnType<typeof createTermsGroup>;

export function readTerms(value: ReturnType<TermsGroup['getRawValue']>): SaveContractTerms {
  return {
    jobTitle: value.jobTitle,
    salary: readAmount(value.salary),
    allowances: value.allowances.map(({ allowanceTypeId, amount }) => ({
      allowanceTypeId,
      amount: readAmount(amount),
    })),
  };
}

@Component({
  selector: 'app-contract-terms-fields',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MoneyPipe,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  templateUrl: './contract-terms-fields.html',
  styleUrl: './contract-terms-fields.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractTermsFields {
  readonly group = input.required<TermsGroup>();
  readonly allowanceTypes = input.required<readonly AllowanceType[]>();

  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly positions = inject(PositionsStore);

  /** The positions, and the title as signed when no position has that name any more. */
  protected readonly jobTitles = computed(() => {
    const names = this.positions.items().map(({ name }) => name);
    const { value } = this.group().controls.jobTitle;
    return value === '' || names.includes(value) ? names : [value, ...names];
  });

  protected addAllowance(): void {
    this.group().controls.allowances.push(createAllowanceGroup(this.formBuilder));
  }

  protected removeAllowance(index: number): void {
    this.group().controls.allowances.removeAt(index);
  }

  /** A type is on a contract once at most. */
  protected isTaken(typeId: string, index: number): boolean {
    return this.group().controls.allowances.controls.some(
      ({ controls }, other) => other !== index && controls.allowanceTypeId.value === typeId,
    );
  }

  protected readShownAmount(text: string): string | null {
    const amount = readAmount(text);
    return /^\d+$/.test(amount) ? amount : null;
  }
}
