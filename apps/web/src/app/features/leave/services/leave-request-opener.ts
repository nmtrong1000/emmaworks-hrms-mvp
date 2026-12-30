import { Injectable, type Injector, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { type Observable, filter, forkJoin, map, switchMap, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { REQUEST_STATUSES } from '@app/core/api/enums';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import {
  LeaveRequestDialog,
  type LeaveRequestDialogData,
  type LeaveRequestSent,
} from '@app/features/leave/components/leave-request-dialog';
import { LeaveTypesStore } from './leave-types-store';

/** Opens the leave request form from any page. */
@Injectable({ providedIn: 'root' })
export class LeaveRequestOpener {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly leaveTypes = inject(LeaveTypesStore);
  private readonly notifier = inject(Notifier);

  /** Emits only once the request is sent. */
  open(injector: Injector, startDate: string | null = null): Observable<void> {
    const year = Number(getCompanyToday().slice(0, 4));
    return forkJoin([
      this.leaveTypes.load(),
      this.api.get('/me/leave-balance', { query: { year } }),
    ]).pipe(
      switchMap(([, balance]) => {
        const types = this.leaveTypes.items().filter((type) => type.active);
        return this.dialog
          .open<LeaveRequestDialog, LeaveRequestDialogData, LeaveRequestSent>(
            LeaveRequestDialog,
            createDialogConfig<LeaveRequestDialogData>({ types, balance, startDate }, injector),
          )
          .afterClosed();
      }),
      filter((sent) => sent !== undefined),
      tap(({ status, fileSaved }) => {
        if (fileSaved) {
          this.notifier.show(
            status === REQUEST_STATUSES.APPROVED
              ? 'leave.request.autoApproved'
              : 'leave.request.sent',
          );
        } else {
          this.notifier.showError('leave.request.sentWithoutFile');
        }
      }),
      map(() => undefined),
    );
  }
}
