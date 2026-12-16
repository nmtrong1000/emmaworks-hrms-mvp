import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import type { ProfileChangeField } from '@app/features/employees/models/employee';

@Component({
  selector: 'app-change-value',
  imports: [TranslatePipe],
  template: `
    @let current = value();
    @if (current === null) {
      <span class="muted">{{ 'employees.approvals.emptyValue' | translate }}</span>
    } @else if (field() === 'gender') {
      {{ 'enums.Gender.' + current | translate }}
    } @else if (field() === 'contractType') {
      {{ 'enums.ContractType.' + current | translate }}
    } @else {
      {{ current }}
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangeValue {
  readonly field = input.required<ProfileChangeField>();
  readonly value = input.required<string | null>();
}
