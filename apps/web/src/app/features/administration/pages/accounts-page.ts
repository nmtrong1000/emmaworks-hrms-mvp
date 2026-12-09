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
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, filter, forkJoin, switchMap } from 'rxjs';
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
import type { StaffRole, UserAccount } from '@app/features/administration/models/account';

/** Every account of one company fits one page. */
const PAGE_SIZE = 100;

const STATUS_TONE: Readonly<Record<UserAccount['status'], StatusTone>> = {
  ACTIVE: 'approved',
  DEACTIVATED: 'rejected',
  CLOSED: 'cancelled',
};

type AccountAction = 'deactivate' | 'activate' | 'resendInvitation';

/** Admin invites users, changes roles, deactivates and activates accounts (AC-3.03 to AC-3.06). */
@Component({
  selector: 'app-accounts-page',
  imports: [
    EmptyState,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTableModule,
    NgTemplateOutlet,
    Person,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './accounts-page.html',
  styleUrl: './administration.scss',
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
  protected readonly accounts = signal<readonly UserAccount[]>([]);
  private readonly names = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected readonly rows = computed(() =>
    this.accounts().map((account) => ({
      account,
      name: account.employeeId === null ? null : (this.names().get(account.employeeId) ?? null),
      isOwn: account.email === this.ownEmail,
    })),
  );

  constructor() {
    this.reload();
  }

  protected getStatusTone(status: UserAccount['status']): StatusTone {
    return STATUS_TONE[status];
  }

  /** Loads the profiles that can be invited, asks for the invitation, then sends it. */
  protected invite(): void {
    this.busy.set(true);
    this.api
      .getPage('/employees', {
        query: { hasAccount: false, status: 'ACTIVE', pageSize: PAGE_SIZE },
      })
      .pipe(
        switchMap((page) => {
          this.busy.set(false);
          return this.dialog
            .open<InviteDialog, InviteDialogData, true>(
              InviteDialog,
              createDialogConfig(
                {
                  candidates: page.items,
                  send: (invitation) => this.sendInvitation(invitation),
                },
                this.injector,
              ),
            )
            .afterClosed();
        }),
        filter((sent) => sent === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.notify('administration.accounts.invited');
          this.reload();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.notify(getErrorKey(error));
        },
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
        this.notify(successKey);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notify(getErrorKey(error));
      },
    });
  }

  private reload(): void {
    this.busy.set(true);
    forkJoin([
      this.api.getPage('/user-accounts', { query: { pageSize: PAGE_SIZE } }),
      this.api.getPage('/employees', { query: { pageSize: PAGE_SIZE } }),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([accounts, employees]) => {
          this.accounts.set(accounts.items);
          this.names.set(new Map(employees.items.map((item) => [item.id, item.fullName])));
          this.errorKey.set(null);
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.errorKey.set(getErrorKey(error));
          this.busy.set(false);
        },
      });
  }

  private notify(key: string): void {
    this.notifier.show(key, 4000);
  }
}
