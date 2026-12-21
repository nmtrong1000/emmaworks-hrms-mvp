import { Injectable, type Injector, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { type Observable, filter, map, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import {
  type Invitation,
  InviteDialog,
  type InviteDialogData,
} from '@app/features/administration/components/invite-dialog';

/** Admin invites an employee, or another Admin when no employee is given. */
@Injectable({ providedIn: 'root' })
export class AccountInviter {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly notifier = inject(Notifier);

  /** Emits once the invitation is sent; closing the dialog emits nothing. */
  invite(employee: InviteDialogData['employee'], injector: Injector): Observable<void> {
    return this.dialog
      .open<InviteDialog, InviteDialogData, true>(
        InviteDialog,
        createDialogConfig(
          { employee, send: (invitation) => this.sendInvitation(invitation) },
          injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((sent) => sent === true),
        tap(() => {
          this.notifier.show('administration.accounts.invited');
        }),
        map(() => undefined),
      );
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
    return this.api.post('/administration/user-accounts', {
      email: invitation.email,
      language: invitation.language,
    });
  }
}
