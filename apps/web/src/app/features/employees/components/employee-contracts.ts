import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EmptyState } from '@app/shared/components/empty-state';
import { StatusChip } from '@app/shared/components/status-chip';
import { CONTRACT_STATUS_TONE } from '@app/features/employees/models/contract';
import {
  type ContractSource,
  ContractsStore,
} from '@app/features/employees/services/contracts-store';

let nextId = 0;

/** The contracts of one employee, each a link to its page. */
@Component({
  selector: 'app-employee-contracts',
  imports: [EmptyState, MatProgressBarModule, RouterLink, StatusChip, TranslatePipe],
  templateUrl: './employee-contracts.html',
  styleUrl: './employee-contracts.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeContracts {
  readonly source = input.required<ContractSource>();

  protected readonly headingId = `contracts-${++nextId}`;
  protected readonly statusTone = CONTRACT_STATUS_TONE;
  protected readonly state = toSignal(inject(ContractsStore).watch(toObservable(this.source)), {
    initialValue: { kind: 'loading' } as const,
  });

  protected getLink(id: string): string[] {
    return this.source().kind === 'own' ? ['/profile/contracts', id] : ['/contracts', id];
  }
}
