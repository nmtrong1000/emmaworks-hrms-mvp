import { REQUEST_STATUSES } from '@app/core/api/enums';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, filter, map, switchMap } from 'rxjs';
import { ApiClient, type Page, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { toEnumOptions } from '@app/shared/table-config';
import { type TableState, createTable } from '@app/shared/table-state';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { StatusChip } from '@app/shared/components/status-chip';
import {
  REQUEST_STATUS_TONE,
  type RequestKind,
  type RequestRow,
  fromCorrection,
  fromOvertime,
} from '@app/features/attendance/models/attendance-requests';

const TAB_PARAM = 'tab';

type RequestQuery = QueryParams<'/me/correction-requests'>;

@Component({
  selector: 'app-own-requests',
  imports: [
    DataTable,
    TableCell,
    DatePipe,
    MatButtonModule,
    MatTabsModule,
    NgTemplateOutlet,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './own-requests.html',
  styleUrl: './own-requests.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OwnRequests {
  readonly version = input(0);

  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly statuses = REQUEST_STATUSES;
  protected readonly statusTone = REQUEST_STATUS_TONE;

  /** From the address, so a link opens the same tab. */
  protected readonly tab = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get(TAB_PARAM))),
    { initialValue: null },
  );

  protected readonly corrections = this.createRequestTable('corrections', (query) =>
    this.api
      .getPage('/me/correction-requests', { query })
      .pipe(map((page) => ({ ...page, items: page.items.map(fromCorrection) }))),
  );
  protected readonly overtime = this.createRequestTable('overtime', (query) =>
    this.api
      .getPage('/me/overtime-requests', { query })
      .pipe(map((page) => ({ ...page, items: page.items.map(fromOvertime) }))),
  );

  protected openTab(index: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [TAB_PARAM]: index === 1 ? 'overtime' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected cancel(row: RequestRow): void {
    const data: ConfirmDialogData = {
      title: 'attendance.requests.cancelTitle',
      message: 'attendance.requests.confirmMessage',
      confirm: 'attendance.requests.cancel',
      parameters: { name: row.employeeName, date: row.workDate },
    };
    this.errorKey.set(null);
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
          return row.kind === 'overtime'
            ? this.api.post('/me/overtime-requests/{id}/cancel', null, { path: { id: row.id } })
            : this.api.post('/me/correction-requests/{id}/cancel', null, { path: { id: row.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifier.show('attendance.requests.cancelled');
          (row.kind === 'overtime' ? this.overtime : this.corrections).reload();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorKey.set(getErrorKey(error));
          // HR may have decided on it meanwhile: show the list as it is now.
          (row.kind === 'overtime' ? this.overtime : this.corrections).reload();
        },
      });
  }

  private createRequestTable(
    kind: RequestKind,
    load: (query: RequestQuery) => Observable<Page<readonly RequestRow[]>>,
  ): TableState<RequestRow> {
    return createTable({
      name: `own-${kind}`,
      prefix: kind,
      columns: [
        {
          key: 'workDate',
          label: 'attendance.fields.date',
          sort: 'workDate',
          text: ({ workDate }: RequestRow) => workDate,
        },
        {
          key: 'times',
          label: kind === 'overtime' ? 'attendance.requests.time' : 'attendance.requests.proposed',
        },
        { key: 'reason', label: 'attendance.requests.reason', sort: 'reason' },
        { key: 'status', label: 'attendance.fields.status' },
        { key: 'actions', label: 'common.actions.label' },
      ],
      search: 'common.table.search.reason',
      filters: [
        { kind: 'dates', label: 'attendance.fields.date' },
        {
          kind: 'values',
          key: 'status',
          label: 'attendance.fields.status',
          options: toEnumOptions('CorrectionRequestStatus', Object.values(REQUEST_STATUSES)),
        },
      ],
      reloadOn: this.version,
      load,
    });
  }
}
