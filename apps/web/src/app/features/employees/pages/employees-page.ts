import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { merge } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { DataTable } from '@app/shared/components/data-table';
import { Person } from '@app/shared/components/person';
import { StatusChip } from '@app/shared/components/status-chip';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions, toRecordOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { DepartmentsStore } from '@app/features/employees/services/departments-store';
import { PositionsStore } from '@app/features/employees/services/positions-store';
import {
  ACCOUNT_STATUSES,
  ACCOUNT_STATUS_TONE,
  EMPLOYEE_STATUSES,
  EMPLOYEE_STATUS_TONE,
  type EmployeeListItem,
} from '@app/features/employees/models/employee';

@Component({
  selector: 'app-employees-page',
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
  templateUrl: './employees-page.html',
  styleUrl: './employees-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeesPage {
  private readonly api = inject(ApiClient);
  private readonly departments = inject(DepartmentsStore);
  private readonly positions = inject(PositionsStore);

  protected readonly statusTone = EMPLOYEE_STATUS_TONE;
  protected readonly accountTone = ACCOUNT_STATUS_TONE;

  protected readonly table = createTable({
    name: 'employees',
    columns: [
      { key: 'person', label: 'employees.list.employee', sort: 'fullName' },
      {
        key: 'department',
        label: 'employees.fields.department',
        sort: 'departmentName',
        text: ({ departmentName }: EmployeeListItem) => departmentName,
      },
      {
        key: 'position',
        label: 'employees.fields.position',
        sort: 'positionName',
        text: ({ positionName }: EmployeeListItem) => positionName,
      },
      { key: 'status', label: 'employees.fields.status' },
      { key: 'account', label: 'employees.fields.account' },
    ],
    search: [
      { field: 'fullName', label: 'common.table.fields.fullName' },
      { field: 'code', label: 'common.table.fields.employeeCode' },
      { field: 'workEmail', label: 'common.table.fields.workEmail' },
    ],
    filters: [
      {
        kind: 'values',
        key: 'departmentId',
        label: 'employees.fields.department',
        options: () => toRecordOptions(this.departments.items()),
      },
      {
        kind: 'values',
        key: 'positionId',
        label: 'employees.fields.position',
        options: () => toRecordOptions(this.positions.items()),
      },
      {
        kind: 'values',
        key: 'status',
        label: 'employees.fields.status',
        options: toEnumOptions('EmployeeStatus', EMPLOYEE_STATUSES),
      },
      {
        kind: 'values',
        key: 'accountStatus',
        label: 'employees.fields.account',
        options: [
          ...toEnumOptions('AccountStatus', ACCOUNT_STATUSES),
          { value: 'NONE', label: 'employees.list.noAccount' },
        ],
      },
    ],
    // Employees who have resigned show only when HR filters by that status.
    load: (query: QueryParams<'/employees'>) =>
      this.api.getPage('/employees', { query: { status: ['ACTIVE'], ...query } }),
  });

  constructor() {
    // Without them the filters have nothing to pick; the list itself still loads.
    merge(this.departments.load(), this.positions.load())
      .pipe(takeUntilDestroyed())
      .subscribe({ error: () => undefined });
  }
}
