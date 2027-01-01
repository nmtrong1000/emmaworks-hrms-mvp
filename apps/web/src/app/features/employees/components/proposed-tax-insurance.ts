import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MoneyPipe } from '@app/core/i18n/money';
import type { ProposedTaxInsuranceChange } from '@app/features/employees/models/tax-insurance';

@Component({
  selector: 'app-proposed-tax-insurance',
  imports: [MoneyPipe, TranslatePipe],
  template: `
    @let request = change();
    <ul>
      <li>
        <span class="field">{{ 'employees.taxInsurance.fromMonth' | translate }}:</span>
        {{ request.fromMonth }}
      </li>
      <li>
        <span class="field">{{ 'employees.taxInsurance.dependants' | translate }}:</span>
        @if (request.currentDependants !== null) {
          <span class="muted">{{ request.currentDependants }}</span>
          →
        }
        {{ request.dependants }}
      </li>
      <li>
        <span class="field">{{ 'employees.taxInsurance.insuranceSalary' | translate }}:</span>
        <!-- Only a pending request has the current values; null then is the contract. -->
        @if (request.currentDependants !== null) {
          <span class="muted">
            @if (request.currentInsuranceSalary === null) {
              {{ 'employees.taxInsurance.fromContract' | translate }}
            } @else {
              {{ request.currentInsuranceSalary | money }}
            }
          </span>
          →
        }
        @if (request.insuranceSalary === null) {
          {{ 'employees.taxInsurance.fromContract' | translate }}
        } @else {
          {{ request.insuranceSalary | money }}
        }
      </li>
    </ul>
  `,
  styleUrl: './proposed-tax-insurance.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProposedTaxInsurance {
  readonly change = input.required<ProposedTaxInsuranceChange>();
}
