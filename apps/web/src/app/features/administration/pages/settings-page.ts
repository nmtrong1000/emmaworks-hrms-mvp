import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';
import { PageTabs } from '@app/shared/components/page-tabs';
import { SETTINGS_TABS } from '@app/features/administration/models/leave-settings';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import {
  CalendarEntryDialog,
  type CalendarEntryDialogData,
} from '@app/features/administration/components/calendar-entry-dialog';
import {
  ENTRY_TYPE_TONE,
  type WorkingCalendarEntry,
  countDays,
} from '@app/features/administration/models/working-calendar';

/** A year has a few dozen entries at most; one page holds them all. */
const PAGE_SIZE = 100;

/**
 * "Cài đặt": the working calendar, public holidays and make-up working days in one list by year
 * (AC-5.01). Leave types come in phase 7.
 */
@Component({
  selector: 'app-settings-page',
  imports: [
    EmptyState,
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
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tabs = SETTINGS_TABS;
  protected readonly columns = ['name', 'type', 'dates', 'days', 'actions'];
  /** The entry being deleted; only its menu waits, the rest of the page stays as it is. */
  protected readonly deletingId = signal<string | null>(null);
  protected readonly filter = signal({ year: Number(getCompanyToday().slice(0, 4)), version: 0 });

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      switchMap(({ year }) =>
        loadList<WorkingCalendarEntry>(
          this.api.getPage('/working-calendar-entries', {
            query: {
              from: `${String(year)}-01-01`,
              to: `${String(year)}-12-31`,
              pageSize: PAGE_SIZE,
            },
          }),
        ),
      ),
      keepRowsWhileLoading<WorkingCalendarEntry>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<WorkingCalendarEntry> },
  );

  protected tone(entry: WorkingCalendarEntry): StatusTone {
    return ENTRY_TYPE_TONE[entry.type];
  }

  protected countDays(entry: WorkingCalendarEntry): number {
    return countDays(entry);
  }

  protected changeYear(by: -1 | 1): void {
    this.filter.update((current) => ({ ...current, year: current.year + by }));
  }

  protected add(): void {
    this.ask('administration.calendar.add', null, (entry) =>
      this.api.post('/working-calendar-entries', entry),
    );
  }

  protected edit(entry: WorkingCalendarEntry): void {
    this.ask('administration.calendar.edit', entry, (changed) =>
      this.api.patch('/working-calendar-entries/{id}', changed, { path: { id: entry.id } }),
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
          return this.api.delete('/working-calendar-entries/{id}', { path: { id: entry.id } });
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
        this.filter.update((current) => ({ ...current, version: current.version + 1 }));
      },
      error: (error: unknown) => {
        this.deletingId.set(null);
        this.notifier.show(getErrorKey(error), 5000);
      },
    };
  }
}
