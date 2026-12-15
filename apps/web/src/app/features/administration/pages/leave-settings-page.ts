import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, filter, map, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { PageTabs } from '@app/shared/components/page-tabs';
import { StatusChip } from '@app/shared/components/status-chip';
import {
  LeaveTypeDialog,
  type LeaveTypeDialogData,
} from '@app/features/administration/components/leave-type-dialog';
import {
  type LeaveType,
  SETTINGS_TABS,
  type SaveLeaveType,
} from '@app/features/administration/models/leave-settings';

/**
 * The "Nghỉ phép" tab of "Cài đặt": the leave types. How annual leave is earned is edited with
 * the annual leave type.
 */
@Component({
  selector: 'app-leave-settings-page',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    MatTableModule,
    NgTemplateOutlet,
    PageTabs,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './leave-settings-page.html',
  styleUrl: './leave-settings-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveSettingsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tabs = SETTINGS_TABS;
  protected readonly columns = ['name', 'maxDays', 'paid', 'attachments', 'status', 'actions'];
  /** The type being turned on or off; only its menu waits, the rest of the page stays as it is. */
  protected readonly changingId = signal<string | null>(null);
  protected readonly errorKey = signal<string | null>(null);
  private readonly version = signal(0);

  protected readonly types = toSignal(
    toObservable(this.version).pipe(
      switchMap(() =>
        loadList(
          this.api.get('/leave-types').pipe(
            map((items: LeaveType[]) => ({
              items,
              pagination: { page: 1, pageSize: items.length, total: items.length },
            })),
          ),
        ),
      ),
      keepRowsWhileLoading<LeaveType>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<LeaveType> },
  );

  protected add(): void {
    this.openDialog('administration.leave.addTitle', null, (type) =>
      this.api.post('/leave-types', type),
    );
  }

  protected edit(type: LeaveType): void {
    this.openDialog('administration.leave.editTitle', type, (changes) =>
      this.api.patch('/leave-types/{id}', changes, { path: { id: type.id } }),
    );
  }

  protected setActive(type: LeaveType, active: boolean): void {
    const path = { id: type.id };
    this.run(
      type.id,
      active
        ? this.api.post('/leave-types/{id}/activate', null, { path })
        : this.api.post('/leave-types/{id}/deactivate', null, { path }),
      active ? 'administration.leave.activated' : 'administration.leave.deactivated',
    );
  }

  private openDialog(
    title: string,
    type: LeaveType | null,
    save: (type: SaveLeaveType) => Observable<unknown>,
  ): void {
    const config = createDialogConfig<LeaveTypeDialogData>({ title, type, save }, this.injector);
    // Annual leave has three fields a step; they need more room than the usual dialog.
    if (type?.balanceRule) {
      config.width = '680px';
      config.maxWidth = '96vw';
    }
    this.dialog
      .open<LeaveTypeDialog, LeaveTypeDialogData, true>(LeaveTypeDialog, config)
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('administration.leave.saved', 3000);
        this.version.update((value) => value + 1);
      });
  }

  private run(id: string, action: Observable<unknown>, doneKey: string): void {
    this.errorKey.set(null);
    this.changingId.set(id);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.changingId.set(null);
        this.notifier.show(doneKey, 3000);
        this.version.update((value) => value + 1);
      },
      error: (error: unknown) => {
        this.changingId.set(null);
        this.errorKey.set(getErrorKey(error));
      },
    });
  }
}
