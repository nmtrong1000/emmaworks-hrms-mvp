import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { toDay } from '@app/core/ui/day-date-adapter';
import { EmptyState } from '@app/shared/components/empty-state';
import type { AuditLogEntry, UserAccount } from '@app/features/administration/models/account';

interface LogFilter {
  readonly from: Date | null;
  readonly to: Date | null;
  readonly actorAccountId: string;
  readonly page: number;
  readonly pageSize: number;
}

interface Lookups {
  readonly accounts: readonly UserAccount[];
  readonly names: ReadonlyMap<string, string>;
}

const NO_LOOKUPS: Lookups = { accounts: [], names: new Map() };

/** A date and time as the API sends it, such as a check-in: shown in Vietnam time (ADR 0016). */
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** Admin views who changed what and when, filtered by date and by user (AC-3.08). */
@Component({
  selector: 'app-audit-log-page',
  imports: [
    DatePipe,
    EmptyState,
    FormsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    NgTemplateOutlet,
    TranslatePipe,
  ],
  templateUrl: './audit-log-page.html',
  styleUrl: './audit-log-page.scss',
  providers: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditLogPage {
  private readonly api = inject(ApiClient);
  private readonly datePipe = inject(DatePipe);

  protected readonly columns = ['createdAt', 'actor', 'action', 'subject', 'changes'];
  protected readonly filter = signal<LogFilter>({
    from: null,
    to: null,
    actorAccountId: '',
    page: 1,
    pageSize: 20,
  });

  /** Accounts for the user filter, and employee names for the subject column. */
  private readonly lookups = toSignal(
    forkJoin([
      this.api.getPage('/user-accounts', { query: { pageSize: 100 } }),
      this.api.getPage('/employees', { query: { pageSize: 100 } }),
    ]).pipe(
      map(([accounts, employees]): Lookups => ({
        accounts: accounts.items,
        names: new Map(employees.items.map((item) => [item.id, item.fullName])),
      })),
      catchError(() => of(NO_LOOKUPS)),
    ),
    { initialValue: NO_LOOKUPS },
  );

  protected readonly accounts = () => this.lookups().accounts;

  protected readonly state = toSignal(
    toObservable(this.filter).pipe(
      switchMap((filter) =>
        this.api
          .getPage('/audit-log', {
            query: {
              page: filter.page,
              pageSize: filter.pageSize,
              from: filter.from === null ? undefined : toDay(filter.from),
              to: filter.to === null ? undefined : toDay(filter.to),
              actorAccountId: filter.actorAccountId === '' ? undefined : filter.actorAccountId,
            },
          })
          .pipe((request) => loadList<AuditLogEntry>(request)),
      ),
      keepRowsWhileLoading<AuditLogEntry>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<AuditLogEntry> },
  );

  protected setFilter(change: Partial<Pick<LogFilter, 'from' | 'to' | 'actorAccountId'>>): void {
    this.filter.update((filter) => ({ ...filter, ...change, page: 1 }));
  }

  protected setPage(event: PageEvent): void {
    this.filter.update((filter) => ({
      ...filter,
      page: event.pageIndex + 1,
      pageSize: event.pageSize,
    }));
  }

  /** The account email; a translation key for a scheduled job or a deleted account. */
  protected getActorLabel(entry: AuditLogEntry): string {
    return (
      entry.actorEmail ??
      (entry.actorAccountId === null
        ? 'administration.auditLog.system'
        : 'administration.auditLog.deletedAccount')
    );
  }

  /** The employee's name; a translation key when there is none or the profile is deleted. */
  protected getEmployeeLabel(entry: AuditLogEntry): string {
    if (entry.employeeId === null) {
      return '—';
    }
    return this.lookups().names.get(entry.employeeId) ?? 'administration.auditLog.deletedEmployee';
  }

  /** ": old → new"; values of employee profile changes come as null and are not shown (BRD 4.5). */
  protected formatValues(change: AuditLogEntry['changes'][number]): string {
    const show = (value: typeof change.old): string => {
      if (value === null) return '—';
      if (typeof value === 'string' && DATE_TIME.test(value)) {
        return this.datePipe.transform(value) ?? value;
      }
      return String(value);
    };
    return `: ${show(change.old)} → ${show(change.new)}`;
  }
}
