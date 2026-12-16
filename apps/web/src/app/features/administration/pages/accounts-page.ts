import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  Injector,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, filter, forkJoin } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { getErrorKey } from '@app/core/api/api-error';
import { AuthService } from '@app/core/auth/auth.service';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { Person } from '@app/shared/components/person';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import {
  type Invitation,
  InviteDialog,
  type InviteDialogData,
} from '@app/features/administration/components/invite-dialog';
import type {
  ProfileListItem,
  StaffRole,
  UserAccount,
} from '@app/features/administration/models/account';

/** Every account and profile of one company fits one page. */
const PAGE_SIZE = 100;

/** An account, or an active profile without one that Admin can invite. */
interface AccountRow {
  readonly key: string;
  readonly name: string | null;
  readonly email: string;
  readonly account: UserAccount | null;
  readonly profile: ProfileListItem | null;
  readonly isOwn: boolean;
}

type StatusFilter = '' | 'NOT_INVITED' | UserAccount['status'];

const STATUS_TONE: Readonly<Record<UserAccount['status'], StatusTone>> = {
  ACTIVE: 'approved',
  DEACTIVATED: 'rejected',
  CLOSED: 'cancelled',
};

type AccountAction = 'deactivate' | 'activate' | 'resendInvitation';

/**
 * Every account, and every active profile not invited yet. Admin invites a profile or an Admin,
 * changes roles, deactivates and activates accounts (AC-3.03 to AC-3.06).
 */
@Component({
  selector: 'app-accounts-page',
  imports: [
    EmptyState,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatSelectModule,
    MatTableModule,
    NgTemplateOutlet,
    Person,
    StatusChip,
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
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ownEmail = inject(AuthService).user()?.email ?? null;

  protected readonly columns = ['person', 'role', 'language', 'status', 'actions'];
  protected readonly statuses: readonly UserAccount['status'][] = [
    'ACTIVE',
    'DEACTIVATED',
    'CLOSED',
  ];
  protected readonly filter = signal<{ q: string; status: StatusFilter }>({ q: '', status: '' });
  private readonly accounts = signal<readonly UserAccount[]>([]);
  private readonly profiles = signal<readonly ProfileListItem[]>([]);
  private readonly uninvited = signal<readonly ProfileListItem[]>([]);
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  /** Profiles not invited yet come first, so Admin sees at once who is left to invite. */
  private readonly allRows = computed((): readonly AccountRow[] => {
    const names = new Map(this.profiles().map((profile) => [profile.id, profile.fullName]));
    return [
      ...this.uninvited().map((profile) => ({
        key: profile.id,
        name: profile.fullName,
        email: profile.workEmail,
        account: null,
        profile,
        isOwn: false,
      })),
      ...this.accounts().map((account) => ({
        key: account.id,
        name: account.employeeId === null ? null : (names.get(account.employeeId) ?? null),
        email: account.email,
        account,
        profile: null,
        isOwn: account.email === this.ownEmail,
      })),
    ];
  });

  protected readonly rows = computed(() => {
    const { q, status } = this.filter();
    const text = q.trim().toLowerCase();
    return this.allRows().filter(
      (row) =>
        (status === '' || (row.account?.status ?? 'NOT_INVITED') === status) &&
        (text === '' ||
          row.email.toLowerCase().includes(text) ||
          (row.name?.toLowerCase().includes(text) ?? false)),
    );
  });

  constructor() {
    this.reload();
  }

  protected getStatusTone(row: AccountRow): StatusTone {
    return row.account === null ? 'pending' : STATUS_TONE[row.account.status];
  }

  protected getStatusKey(row: AccountRow): string {
    return row.account === null
      ? 'administration.accounts.notInvited'
      : `enums.AccountStatus.${row.account.status}`;
  }

  protected setFilter(change: Partial<{ q: string; status: StatusFilter }>): void {
    this.filter.update((current) => ({ ...current, ...change }));
  }

  /** Asks for the invitation of a profile, or of an Admin without one, then sends it. */
  protected invite(profile: ProfileListItem | null): void {
    this.dialog
      .open<InviteDialog, InviteDialogData, true>(
        InviteDialog,
        createDialogConfig(
          { employee: profile, send: (invitation) => this.sendInvitation(invitation) },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((sent) => sent === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('administration.accounts.invited');
        this.reload();
      });
  }

  protected changeRole(account: UserAccount, role: StaffRole): void {
    this.run(
      this.api.patch('/user-accounts/{id}', { role }, { path: { id: account.id } }),
      'administration.accounts.roleChanged',
    );
  }

  protected act(account: UserAccount, action: AccountAction): void {
    const request = (): Observable<unknown> => {
      const options = { path: { id: account.id } };
      switch (action) {
        case 'deactivate':
          return this.api.post('/user-accounts/{id}/deactivate', null, options);
        case 'activate':
          return this.api.post('/user-accounts/{id}/activate', null, options);
        case 'resendInvitation':
          return this.api.post('/user-accounts/{id}/resend-invitation', null, options);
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
        this.run(request(), `administration.accounts.${action}.done`);
      });
  }

  private sendInvitation(invitation: Invitation): Observable<unknown> {
    if (invitation.kind === 'employee') {
      const { employeeId, role, language } = invitation;
      return this.api.post(
        '/employees/{id}/account',
        { role, language },
        { path: { id: employeeId } },
      );
    }
    return this.api.post('/user-accounts', {
      email: invitation.email,
      language: invitation.language,
    });
  }

  private run(request: Observable<unknown>, successKey: string): void {
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.notifier.show(successKey);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notifier.showError(getErrorKey(error));
      },
    });
  }

  private reload(): void {
    this.busy.set(true);
    forkJoin([
      this.api.getPage('/user-accounts', { query: { pageSize: PAGE_SIZE } }),
      this.api.getPage('/employees', { query: { pageSize: PAGE_SIZE } }),
      this.api.getPage('/employees', {
        query: { hasAccount: false, status: 'ACTIVE', pageSize: PAGE_SIZE },
      }),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([accounts, profiles, uninvited]) => {
          this.accounts.set(accounts.items);
          this.profiles.set(profiles.items);
          this.uninvited.set(uninvited.items);
          this.errorKey.set(null);
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.errorKey.set(getErrorKey(error));
          this.busy.set(false);
        },
      });
  }
}
