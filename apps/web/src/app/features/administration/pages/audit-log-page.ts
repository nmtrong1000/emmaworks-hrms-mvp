import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from '@app/core/api/enums';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, forkJoin, map, of } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { type AuditLogEntry, type UserAccount } from '@app/features/administration/models/account';
import { getAuditValueKey } from '@app/features/administration/models/audit-log';

interface Lookups {
  readonly accounts: readonly UserAccount[];
  readonly names: ReadonlyMap<string, string>;
}

const NO_LOOKUPS: Lookups = { accounts: [], names: new Map() };

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

@Component({
  selector: 'app-audit-log-page',
  imports: [DataTable, DatePipe, TableCell, TranslatePipe],
  templateUrl: './audit-log-page.html',
  styleUrl: './audit-log-page.scss',
  providers: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditLogPage {
  private readonly api = inject(ApiClient);
  private readonly datePipe = inject(DatePipe);
  private readonly translate = inject(TranslateService);

  private readonly lookups = toSignal(
    forkJoin([
      this.api.getPage('/administration/user-accounts', { query: { pageSize: 100 } }),
      this.api.getPage('/employees', { query: { pageSize: 100 } }),
    ]).pipe(
      map(([accounts, employees]): Lookups => ({
        accounts: accounts.items,
        names: new Map(employees.items.map((item) => [item.id, item.fullName])),
      })),
      catchError(() => of(NO_LOOKUPS)),
    ),
    { initialValue: NO_LOOKUPS },
  );

  protected readonly table = createTable({
    name: 'audit-log',
    columns: [
      { key: 'createdAt', label: 'administration.auditLog.when', sort: 'createdAt' },
      { key: 'actor', label: 'administration.auditLog.actor' },
      { key: 'action', label: 'administration.auditLog.action' },
      { key: 'subject', label: 'administration.auditLog.employee' },
      { key: 'changes', label: 'administration.auditLog.changes' },
    ],
    filters: [
      { kind: 'dates', label: 'administration.auditLog.when' },
      {
        kind: 'values',
        key: 'actorAccountId',
        label: 'administration.auditLog.actor',
        options: () => this.lookups().accounts.map(({ id, email }) => ({ value: id, text: email })),
      },
      {
        kind: 'values',
        key: 'employeeId',
        label: 'administration.auditLog.employee',
        options: () => [...this.lookups().names].map(([value, text]) => ({ value, text })),
      },
      {
        kind: 'values',
        key: 'action',
        label: 'administration.auditLog.action',
        options: toEnumOptions('AuditAction', Object.values(AUDIT_ACTIONS)),
      },
      {
        kind: 'values',
        key: 'entityType',
        label: 'administration.auditLog.entityType',
        options: toEnumOptions('AuditEntityType', Object.values(AUDIT_ENTITY_TYPES)),
      },
    ],
    load: (query: QueryParams<'/administration/audit-log'>) =>
      this.api.getPage('/administration/audit-log', { query }),
  });

  protected getActorLabel(entry: AuditLogEntry): string {
    return (
      entry.actorEmail ??
      (entry.actorAccountId === null
        ? 'administration.auditLog.system'
        : 'administration.auditLog.deletedAccount')
    );
  }

  protected getEmployeeLabel(entry: AuditLogEntry): string {
    if (entry.employeeId === null) {
      return 'common.none';
    }
    return this.lookups().names.get(entry.employeeId) ?? 'administration.auditLog.deletedEmployee';
  }

  /** An old or new value; values of employee profile changes come as null and are not shown. */
  protected formatValue(
    { entityType }: AuditLogEntry,
    field: string,
    value: string | number | boolean,
  ): string {
    const key = getAuditValueKey(entityType, field, value);
    if (key !== null) {
      return String(this.translate.instant(key));
    }
    if (typeof value === 'string' && DATE_TIME.test(value)) {
      return this.datePipe.transform(value) ?? value;
    }
    return String(value);
  }
}
