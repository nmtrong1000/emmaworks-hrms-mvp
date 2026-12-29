import { ENTITLEMENT_STATUSES, REQUEST_STATUSES } from '@app/core/api/enums';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { type Observable, catchError, filter, map, of, scan, startWith, switchMap } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { FileTransfer } from '@app/core/files/file-transfer';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { LanguageService } from '@app/core/i18n/language';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions, toRecordOptions } from '@app/shared/table-config';
import { createTable } from '@app/shared/table-state';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { LeaveBalanceFigures } from '@app/shared/components/leave-balance-figures';
import { type LeaveBalance, formatDays } from '@app/shared/models/leave-balance';
import { StatusChip } from '@app/shared/components/status-chip';
import {
  LeaveRequestDialog,
  type LeaveRequestDialogData,
} from '@app/features/leave/components/leave-request-dialog';
import {
  AttachmentDialog,
  type AttachmentDialogData,
} from '@app/features/leave/components/attachment-dialog';
import {
  type LeaveRequest,
  LEAVE_STATUS_TONE,
  describePeriod,
} from '@app/features/leave/models/leave';
import { LeaveTypesStore } from '@app/features/leave/services/leave-types-store';

type BalanceState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly value: LeaveBalance; readonly isLoading: boolean }
  | { readonly kind: 'failed'; readonly errorKey: string };

const INITIAL_BALANCESTATE: BalanceState = { kind: 'loading' };

@Component({
  selector: 'app-leave-page',
  imports: [
    LeaveBalanceFigures,
    MatButtonToggleModule,
    DataTable,
    TableCell,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './leave-page.html',
  styleUrl: './leave-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeavePage {
  private readonly api = inject(ApiClient);
  private readonly leaveTypes = inject(LeaveTypesStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly files = inject(FileTransfer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly thisYear = Number(getCompanyToday().slice(0, 4));
  protected readonly year = signal(this.thisYear);
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  private readonly version = signal(0);
  protected readonly balance = toSignal(
    toObservable(computed(() => ({ year: this.year(), version: this.version() }))).pipe(
      switchMap(({ year }) => this.loadBalance(year)),
      // Keep the shown figures while the next year loads, so the card does not jump.
      scan(
        (shown: BalanceState, next): BalanceState =>
          next.kind === 'loading' && shown.kind === 'loaded' ? { ...shown, isLoading: true } : next,
        INITIAL_BALANCESTATE,
      ),
    ),
    { initialValue: INITIAL_BALANCESTATE },
  );

  protected readonly entitlementStatuses = ENTITLEMENT_STATUSES;
  protected readonly statusTone = LEAVE_STATUS_TONE;

  protected readonly table = createTable({
    name: 'own-leave',
    columns: [
      {
        key: 'type',
        label: 'leave.fields.type',
        text: ({ leaveTypeName }: LeaveRequest) => leaveTypeName,
      },
      { key: 'period', label: 'leave.fields.period', sort: 'startDate' },
      { key: 'reason', label: 'leave.fields.reason', sort: 'reason' },
      { key: 'status', label: 'leave.fields.status' },
      { key: 'history', label: 'leave.fields.history' },
      { key: 'actions', label: 'common.actions.label' },
    ],
    search: 'common.table.search.reason',
    filters: [
      {
        kind: 'values',
        key: 'leaveTypeId',
        label: 'leave.fields.type',
        options: () => toRecordOptions(this.leaveTypes.items()),
      },
      { kind: 'dates', label: 'leave.fields.period' },
      {
        kind: 'values',
        key: 'status',
        label: 'leave.fields.status',
        options: toEnumOptions('LeaveRequestStatus', Object.values(REQUEST_STATUSES)),
      },
    ],
    reloadOn: this.version,
    load: (query: QueryParams<'/me/leave-requests'>) =>
      this.api.getPage('/me/leave-requests', { query }),
  });

  constructor() {
    // Without them the filter has nothing to pick; the list itself still loads.
    this.leaveTypes
      .load()
      .pipe(takeUntilDestroyed())
      .subscribe({ error: () => undefined });
  }

  protected formatDays(value: string): string {
    return formatDays(value, this.language.current());
  }

  protected describePeriod(request: LeaveRequest): string {
    return describePeriod(request, (half) =>
      String(this.translate.instant(`enums.DayHalf.${half}`)),
    );
  }

  protected showYear(year: number): void {
    this.year.set(year);
  }

  protected newRequest(): void {
    this.errorKey.set(null);
    this.leaveTypes
      .load()
      .pipe(
        map(() => this.leaveTypes.items().filter((type) => type.active)),
        switchMap((types) => {
          const config = createDialogConfig<LeaveRequestDialogData>({ types }, this.injector);
          return this.dialog
            .open<LeaveRequestDialog, LeaveRequestDialogData, true>(LeaveRequestDialog, config)
            .afterClosed();
        }),
        filter((sent) => sent === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.notifier.show('leave.request.sent');
          this.reload();
        },
        error: (error: unknown) => {
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  protected cancel(request: LeaveRequest): void {
    const data: ConfirmDialogData = {
      title: 'leave.request.cancelTitle',
      message: 'leave.request.cancelMessage',
      confirm: 'leave.request.cancel',
      parameters: { type: request.leaveTypeName, period: this.describePeriod(request) },
    };
    this.run(
      this.dialog
        .open<ConfirmDialog, ConfirmDialogData, boolean>(
          ConfirmDialog,
          createDialogConfig(data, this.injector),
        )
        .afterClosed()
        .pipe(
          filter((confirmed) => confirmed === true),
          switchMap(() => {
            this.busy.set(true);
            return this.api.post('/me/leave-requests/{id}/cancel', null, {
              path: { id: request.id },
            });
          }),
        ),
      'leave.request.cancelled',
    );
  }

  protected attach(request: LeaveRequest): void {
    this.errorKey.set(null);
    const path = { id: request.id };
    const title =
      request.attachment === null ? 'leave.attachments.add' : 'leave.attachments.replace';
    const upload: AttachmentDialogData['upload'] = (file, contentType) =>
      this.api
        .post(
          '/me/leave-requests/{id}/attachment-uploads',
          { fileName: file.name, contentType },
          {
            path,
          },
        )
        .pipe(
          switchMap((target) =>
            this.files
              .upload(target, file)
              .pipe(
                switchMap(() =>
                  this.api.post(
                    '/me/leave-requests/{id}/attach',
                    { uploadKey: target.uploadKey, fileName: file.name },
                    { path },
                  ),
                ),
              ),
          ),
        );
    this.dialog
      .open<AttachmentDialog, AttachmentDialogData, true>(
        AttachmentDialog,
        createDialogConfig<AttachmentDialogData>({ title, upload }, this.injector),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('leave.attachments.added');
        this.reload();
      });
  }

  protected download(request: LeaveRequest): void {
    this.errorKey.set(null);
    this.api
      .get('/me/leave-requests/{id}/attachment/download-url', { path: { id: request.id } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (link) => {
          this.files.download(link.url);
        },
        error: (error: unknown) => {
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  private loadBalance(year: number): Observable<BalanceState> {
    return this.api.get('/me/leave-balance', { query: { year } }).pipe(
      map((value): BalanceState => ({ kind: 'loaded', value, isLoading: false })),
      catchError((error: unknown) =>
        of<BalanceState>({ kind: 'failed', errorKey: getErrorKey(error) }),
      ),
      startWith<BalanceState>({ kind: 'loading' }),
    );
  }

  private run(action: Observable<unknown>, doneKey: string): void {
    this.errorKey.set(null);
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifier.show(doneKey);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorKey.set(getErrorKey(error));
        // Someone may have decided on it meanwhile: show the list as it is now.
        this.reload();
      },
    });
  }

  private reload(): void {
    this.version.update((value) => value + 1);
  }
}
