import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { DataTable } from '@app/shared/components/data-table';
import { Person } from '@app/shared/components/person';
import { TableCell } from '@app/shared/components/table-cell';
import { createTable } from '@app/shared/table-state';
import type { ContractEmployee } from '@app/features/employees/models/contract';

/** The employees the user may add a contract for; a row opens the form of the same page. */
@Component({
  selector: 'app-contract-employee-picker',
  imports: [DataTable, Person, RouterLink, TableCell, TranslatePipe],
  templateUrl: './contract-employee-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractEmployeePicker {
  private readonly api = inject(ApiClient);

  protected readonly table = createTable({
    name: 'contract-employees',
    columns: [
      { key: 'employee', label: 'employees.list.employee', sort: 'fullName' },
      {
        key: 'department',
        label: 'employees.fields.department',
        text: ({ departmentName }: ContractEmployee) => departmentName,
      },
      {
        key: 'position',
        label: 'employees.fields.position',
        text: ({ positionName }: ContractEmployee) => positionName,
      },
      { key: 'contract', label: 'employees.contracts.latest' },
      { key: 'endDate', label: 'employees.contracts.fields.endDate', sort: 'endDate' },
    ],
    search: 'common.table.search.person',
    hasSettings: false,
    load: (query: QueryParams<'/contracts/employees'>) =>
      this.api.getPage('/contracts/employees', { query }),
  });
}
