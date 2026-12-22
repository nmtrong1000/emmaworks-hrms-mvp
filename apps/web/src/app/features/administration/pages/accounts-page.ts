import { ACCOUNT_STATUSES, ACCOUNT_LANGUAGES } from '@app/core/api/enums';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, catchError, filter, map, of } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { AuthService } from '@app/core/auth/auth.service';
import { ROLES, type StaffRole } from '@app/core/auth/role';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { DataTable } from '@app/shared/components/data-table';
import { PageTabs } from '@app/shared/components/page-tabs';
import { Person } from '@app/shared/components/person';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import {
  ACCOUNT_TABS,
  ROLE_ICONS,
  type UserAccount,
} from '@app/features/administration/models/account';
import { AccountInviter } from '@app/features/administration/services/account-inviter';

/** Every profile of one company fits one page. */
const PROFILE_PAGE_SIZE = 100;

const STATUS_TONE: Readonly<Record<UserAccount['status'], StatusTone>> = {
  ACTIVE: 'approved',
  DEACTIVATED: 'rejected',
  CLOSED: 'cancelled',
};

type AccountAction = 'deactivate' | 'activate' | 'resendInvitation';

@Component({
  selector: 'app-accounts-page',
  imports: [
    DataTable,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    PageTabs,
    Person,
    StatusChip,
    TableCell,
    TranslatePipe,
  ],
  templateUrl: './accounts-page.html',
  styleUrl: './accounts-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly inviter = inject(AccountInviter);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tabs = ACCOUNT_TABS;
  protected readonly ownEmail = inject(AuthService).user()?.email ?? null;
  protected readonly statuses = ACCOUNT_STATUSES;
  protected readonly statusTone = STATUS_TONE;
  protected readonly roleIcons = ROLE_ICONS;
  protected readonly busy = signal(false);

  /** Full names by employee; without them the list shows the emails. */
  private readonly names = toSignal(
    this.api.getPage('/employees', { query: { pageSize: PROFILE_PAGE_SIZE } }).pipe(
      map((page) => new Map(page.items.map(({ id, fullName }) => [id, fullName]))),
      catchError(() => of(new Map<string, string>())),
    ),
    { initialValue: new Map<string, string>() },
  );

  protected readonly table = createTable({
    name: 'accounts',
    columns: [
      { key: 'user', label: 'administration.fields.user', sort: 'email' },
      { key: 'role', label: 'administration.fields.role' },
      { key: 'language', label: 'administration.fields.language' },
      { key: 'status', label: 'administration.fields.status' },
      { key: 'actions', label: 'common.actions.label' },
    ],
    search: 'common.table.search.nameOrEmail',
    filters: [
      {
        kind: 'values',
        key: 'role',
        label: 'administration.fields.role',
        options: toEnumOptions('Role', Object.values(ROLES)),
      },
      {
        kind: 'values',
        key: 'language',
        label: 'administration.fields.language',
        options: toEnumOptions('Language', Object.values(ACCOUNT_LANGUAGES)),
      },
      {
        kind: 'values',
        key: 'status',
        label: 'administration.fields.status',
        options: toEnumOptions('AccountStatus', Object.values(ACCOUNT_STATUSES)),
      },
    ],
    load: (query: QueryParams<'/administration/user-accounts'>) =>
      this.api.getPage('/administration/user-accounts', { query }),
  });

  protected getName(account: UserAccount): string {
    return (account.employeeId && this.names().get(account.employeeId)) ?? account.email;
  }

  /** Admin accounts keep their role. */
  protected listOtherRoles(account: UserAccount): readonly StaffRole[] {
    return account.role === ROLES.ADMIN
      ? []
      : [ROLES.EMPLOYEE, ROLES.HR, ROLES.MANAGER].filter((role) => role !== account.role);
  }

  protected invite(): void {
    this.inviter
      .invite(null, this.injector)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.table.reload();
      });
  }

  protected changeRole(account: UserAccount, role: StaffRole): void {
    this.run(
      this.api.patch('/administration/user-accounts/{id}', { role }, { path: { id: account.id } }),
      'administration.accounts.roleChanged',
    );
  }

  protected act(account: UserAccount, action: AccountAction): void {
    const sendAction = (): Observable<unknown> => {
      const options = { path: { id: account.id } };
      switch (action) {
        case 'deactivate':
          return this.api.post('/administration/user-accounts/{id}/deactivate', null, options);
        case 'activate':
          return this.api.post('/administration/user-accounts/{id}/activate', null, options);
        case 'resendInvitation':
          return this.api.post(
            '/administration/user-accounts/{id}/resend-invitation',
            null,
            options,
          );
      }
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: `administration.accounts.${action}.title`,
            message: `administration.accounts.${action}.message`,
            confirm: `administration.accounts.${action}.confirm`,
            parameters: { email: account.email },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.run(sendAction(), `administration.accounts.${action}.done`);
      });
  }

  private run(request: Observable<unknown>, successKey: string): void {
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifier.show(successKey);
        this.table.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifier.showError(getErrorKey(error));
      },
    });
  }
}
