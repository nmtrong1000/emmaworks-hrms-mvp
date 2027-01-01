import { CALENDAR_ENTRY_TYPES } from '@app/core/api/enums';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '@app/core/auth/auth.service';
import { ROLES } from '@app/core/auth/role';
import { POLICY_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { filter, switchMap } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { countDays, getCompanyToday } from '@app/core/i18n/date-format';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { createTable } from '@app/shared/table-state';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { StatusChip } from '@app/shared/components/status-chip';
import {
  CalendarEntryDialog,
  type CalendarEntryDialogData,
} from '@app/features/administration/components/calendar-entry-dialog';
import {
  ENTRY_TYPE_TONE,
  type WorkingCalendarEntry,
} from '@app/features/administration/models/working-calendar';

@Component({
  selector: 'app-calendar-page',
  imports: [
    DataTable,
    MatButtonModule,
    MatIconModule,
    StatusChip,
    PageTabs,
    TableCell,
    TranslatePipe,
  ],
  templateUrl: './calendar-page.html',
  styleUrl: './calendar-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly canEdit = inject(AuthService).user()?.role === ROLES.ADMIN;
  protected readonly policyTabs = POLICY_TABS;
  protected readonly deletingId = signal<string | null>(null);
  protected readonly year = signal(Number(getCompanyToday().slice(0, 4)));
  protected readonly typeTone = ENTRY_TYPE_TONE;

  protected readonly table = createTable({
    name: 'calendar',
    columns: [
      { key: 'name', label: 'administration.calendar.name', sort: 'name' },
      { key: 'type', label: 'administration.calendar.type' },
      {
        key: 'dates',
        label: 'administration.calendar.dates',
        sort: 'startDate',
        text: ({ startDate, endDate }: WorkingCalendarEntry) =>
          startDate === endDate ? startDate : `${startDate} – ${endDate}`,
      },
      {
        key: 'days',
        label: 'administration.calendar.days',
        sort: 'days',
        numeric: true,
        text: ({ startDate, endDate }: WorkingCalendarEntry) => countDays(startDate, endDate),
      },
      ...(this.canEdit ? [{ key: 'actions', label: 'common.actions.label' }] : []),
    ],
    search: 'common.table.search.name',
    filters: [
      {
        kind: 'values',
        key: 'type',
        label: 'administration.calendar.type',
        options: Object.values(CALENDAR_ENTRY_TYPES).map((value) => ({
          value,
          label: `administration.calendar.types.${value}`,
        })),
      },
    ],
    reloadOn: this.year,
    load: (query: QueryParams<'/administration/working-calendar-entries'>) =>
      this.api.getPage('/administration/working-calendar-entries', {
        query: {
          ...query,
          from: `${String(this.year())}-01-01`,
          to: `${String(this.year())}-12-31`,
        },
      }),
  });

  protected changeYear(by: -1 | 1): void {
    this.year.update((year) => year + by);
  }

  protected add(): void {
    this.ask('administration.calendar.add', null, (entry) =>
      this.api.post('/administration/working-calendar-entries', entry),
    );
  }

  protected edit(entry: WorkingCalendarEntry): void {
    this.ask('administration.calendar.edit', entry, (changed) =>
      this.api.patch('/administration/working-calendar-entries/{id}', changed, {
        path: { id: entry.id },
      }),
    );
  }

  protected remove(entry: WorkingCalendarEntry): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'administration.calendar.delete',
            message: 'administration.calendar.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { name: entry.name },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.deletingId.set(entry.id);
          return this.api.delete('/administration/working-calendar-entries/{id}', {
            path: { id: entry.id },
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('administration.calendar.deleted'));
  }

  private ask(
    title: string,
    entry: WorkingCalendarEntry | null,
    save: CalendarEntryDialogData['save'],
  ): void {
    this.dialog
      .open<CalendarEntryDialog, CalendarEntryDialogData, true>(
        CalendarEntryDialog,
        createDialogConfig({ title, entry, save }, this.injector),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(this.handle('administration.calendar.saved'));
  }

  private handle(successKey: string) {
    return {
      next: () => {
        this.deletingId.set(null);
        this.notifier.show(successKey);
        this.table.reload();
      },
      error: (error: unknown) => {
        this.deletingId.set(null);
        this.notifier.showError(getErrorKey(error));
      },
    };
  }
}
