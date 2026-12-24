import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { CONTRACT_STATUSES, CONTRACT_TYPES } from '@app/core/api/enums';
import { DataTable } from '@app/shared/components/data-table';
import { Person } from '@app/shared/components/person';
import { StatusChip } from '@app/shared/components/status-chip';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import {
  CONTRACT_STATUS_TONE,
  type ContractListItem,
} from '@app/features/employees/models/contract';

@Component({
  selector: 'app-contracts-page',
  imports: [
    DataTable,
    MatButtonModule,
    MatIconModule,
    Person,
    RouterLink,
    StatusChip,
    TableCell,
    TranslatePipe,
  ],
  templateUrl: './contracts-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractsPage {
  private readonly api = inject(ApiClient);

  protected readonly statusTone = CONTRACT_STATUS_TONE;

  protected readonly table = createTable({
    name: 'contracts',
    columns: [
      { key: 'number', label: 'employees.contracts.fields.number', sort: 'number' },
      { key: 'employee', label: 'employees.list.employee' },
      { key: 'type', label: 'employees.contracts.fields.type', sort: 'type' },
      {
        key: 'startDate',
        label: 'employees.contracts.fields.startDate',
        sort: 'startDate',
        text: ({ startDate }: ContractListItem) => startDate,
      },
      {
        key: 'endDate',
        label: 'employees.contracts.fields.endDate',
        text: ({ effectiveEndDate }: ContractListItem) => effectiveEndDate,
      },
      { key: 'status', label: 'employees.fields.status' },
      { key: 'signed', label: 'employees.contracts.signature' },
    ],
    search: 'common.table.search.contract',
    filters: [
      {
        kind: 'values',
        key: 'type',
        label: 'employees.contracts.fields.type',
        options: toEnumOptions('ContractType', Object.values(CONTRACT_TYPES)),
      },
      {
        kind: 'values',
        key: 'status',
        label: 'employees.fields.status',
        options: toEnumOptions('ContractStatus', Object.values(CONTRACT_STATUSES)),
      },
    ],
    load: (query: QueryParams<'/contracts'>) => this.api.getPage('/contracts', { query }),
  });
}
