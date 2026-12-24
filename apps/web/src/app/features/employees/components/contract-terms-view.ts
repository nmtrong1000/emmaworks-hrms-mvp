import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MoneyPipe } from '@app/core/i18n/money';
import type { ContractTerms } from '@app/features/employees/models/contract';

@Component({
  selector: 'app-contract-terms-view',
  imports: [MoneyPipe, TranslatePipe],
  template: `
    @let shown = terms();
    <dl>
      <div>
        <dt>{{ 'employees.contracts.fields.jobTitle' | translate }}</dt>
        <dd>{{ shown.jobTitle }}</dd>
      </div>
      <div>
        <dt>{{ 'employees.contracts.fields.salary' | translate }}</dt>
        <dd>{{ shown.salary | money }}</dd>
      </div>
      <div>
        <dt>{{ 'employees.contracts.fields.allowances' | translate }}</dt>
        @for (allowance of shown.allowances; track allowance.allowanceTypeId) {
          <dd>{{ allowance.allowanceTypeName }}: {{ allowance.amount | money }}</dd>
        } @empty {
          <dd class="muted">{{ 'common.none' | translate }}</dd>
        }
      </div>
    </dl>
  `,
  styleUrl: './contract-terms-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractTermsView {
  readonly terms = input.required<ContractTerms>();
}
