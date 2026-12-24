import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { CONTRACT_CHANGE_ACTIONS, EMPLOYEE_STATUSES } from '@app/core/api/enums';
import { loadValue } from '@app/core/api/load-state';
import { Notifier } from '@app/core/ui/notifier';
import { Breadcrumb } from '@app/shared/components/breadcrumb';
import { AllowanceTypesStore } from '@app/shared/services/allowance-types-store';
import { PositionsStore } from '@app/shared/services/positions-store';
import { ContractEmployeePicker } from '@app/features/employees/components/contract-employee-picker';
import { ContractForm, type ContractInput } from '@app/features/employees/components/contract-form';
import { listOfferedTypes, suggestStartDate } from '@app/features/employees/models/contract';
import type { Employee } from '@app/features/employees/models/employee';
import { ContractsStore } from '@app/features/employees/services/contracts-store';

/** Lists the employees, then shows the form of the one in the address. */
@Component({
  selector: 'app-new-contract-page',
  imports: [
    Breadcrumb,
    ContractEmployeePicker,
    ContractForm,
    MatButtonModule,
    MatProgressBarModule,
    RouterLink,
    TranslatePipe,
  ],
  templateUrl: './new-contract-page.html',
  styleUrl: './new-contract-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewContractPage {
  /** From the address. */
  readonly employeeId = input<string>();

  private readonly api = inject(ApiClient);
  private readonly store = inject(ContractsStore);
  private readonly allowanceTypes = inject(AllowanceTypesStore);
  private readonly positions = inject(PositionsStore);
  private readonly notifier = inject(Notifier);
  private readonly router = inject(Router);

  protected readonly state = toSignal(
    toObservable(this.employeeId).pipe(
      switchMap((id) => (id === undefined ? of(null) : loadValue(this.load(id)))),
    ),
    { initialValue: null },
  );

  protected getRefusal(employee: Employee): string | null {
    if (employee.status === EMPLOYEE_STATUSES.RESIGNED) {
      return 'errors.CONTRACTS_RESIGNED';
    }
    return employee.canEdit || employee.isOwnProfile ? null : 'errors.CONTRACTS_NOT_EDITABLE';
  }

  protected buildSave(employee: Employee): (input: ContractInput) => Observable<unknown> {
    return ({ contract, history, signedCopy }) =>
      employee.isOwnProfile
        ? this.store
            .requestChange(
              { action: CONTRACT_CHANGE_ACTIONS.ADD_CONTRACT, contract },
              signedCopy,
              history,
            )
            .pipe(
              tap(() => {
                this.notifier.show('employees.profile.submitted');
                void this.router.navigate(['/profile']);
              }),
            )
        : this.store.create(employee.id, contract, history).pipe(
            tap(({ id }) => {
              this.notifier.show('employees.contracts.saved');
              void this.router.navigate(['/contracts', id], { replaceUrl: true });
            }),
          );
  }

  private load(id: string) {
    return forkJoin([
      this.api.get('/employees/{id}', { path: { id } }),
      this.store.listOf(id),
      this.allowanceTypes.load(),
      this.positions.load(),
    ]).pipe(
      switchMap(([employee, contracts]) =>
        (employee.isOwnProfile ? this.store.hasPendingRequest() : of(false)).pipe(
          map((hasPendingRequest) => ({
            employee,
            contracts,
            hasPendingRequest,
            suggestedStart: suggestStartDate(employee, contracts),
            allowanceTypes: listOfferedTypes(this.allowanceTypes.items(), null),
          })),
        ),
      ),
    );
  }
}
