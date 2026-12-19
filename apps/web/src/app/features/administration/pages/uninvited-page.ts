import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { DataTable } from '@app/shared/components/data-table';
import { PageTabs } from '@app/shared/components/page-tabs';
import { Person } from '@app/shared/components/person';
import { TableCell } from '@app/shared/components/table-cell';
import { createTable } from '@app/shared/table-state';
import { ACCOUNT_TABS, type ProfileListItem } from '@app/features/administration/models/account';
import { AccountInviter } from '@app/features/administration/services/account-inviter';

/** The employees at work who have no account yet. */
@Component({
  selector: 'app-uninvited-page',
  imports: [DataTable, MatButtonModule, MatIconModule, PageTabs, Person, TableCell, TranslatePipe],
  templateUrl: './uninvited-page.html',
  styleUrl: './uninvited-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UninvitedPage {
  private readonly api = inject(ApiClient);
  private readonly injector = inject(Injector);
  private readonly inviter = inject(AccountInviter);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tabs = ACCOUNT_TABS;

  protected readonly table = createTable({
    name: 'uninvited',
    columns: [
      { key: 'person', label: 'employees.list.employee', sort: 'fullName' },
      { key: 'actions', label: 'common.actions.label' },
    ],
    search: [
      { field: 'fullName', label: 'common.table.fields.fullName' },
      { field: 'workEmail', label: 'common.table.fields.workEmail' },
    ],
    load: (query: QueryParams<'/employees'>) =>
      this.api.getPage('/employees', {
        query: { ...query, hasAccount: false, status: ['ACTIVE'] },
      }),
  });

  protected invite(employee: ProfileListItem | null): void {
    this.inviter
      .invite(employee, this.injector)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.table.reload();
      });
  }
}
