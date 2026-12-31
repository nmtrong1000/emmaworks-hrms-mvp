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
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, filter, map, merge, of, scan, startWith, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { REQUEST_STATUSES } from '@app/core/api/enums';
import { AuthService } from '@app/core/auth/auth.service';
import { hasHrPermissions } from '@app/core/auth/role';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { Notifier } from '@app/core/ui/notifier';
import { FilterButton } from '@app/shared/components/filter-button';
import { MonthNav } from '@app/shared/components/month-nav';
import { DepartmentsStore } from '@app/shared/services/departments-store';
import { PositionsStore } from '@app/shared/services/positions-store';
import { type FilterValues, type TableFilter, toRecordOptions } from '@app/shared/table-config';
import { CalendarTags } from '@app/features/leave/components/calendar-tags';
import { MonthGrid } from '@app/features/leave/components/month-grid';
import type { LeavePeriod } from '@app/features/leave/models/leave';
import {
  type CalendarMonth,
  type CalendarTag,
  buildWeeks,
  filterByTags,
  filterByUnit,
  listEvents,
  listTags,
} from '@app/features/leave/models/leave-calendar';
import { LeaveRequestOpener } from '@app/features/leave/services/leave-request-opener';

type MonthState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly value: CalendarMonth; readonly isLoading: boolean }
  | { readonly kind: 'failed'; readonly errorKey: string };

@Component({
  selector: 'app-leave-calendar-page',
  imports: [CalendarTags, FilterButton, MatProgressBarModule, MonthGrid, MonthNav, TranslatePipe],
  templateUrl: './leave-calendar-page.html',
  styleUrl: './leave-calendar-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveCalendarPage {
  private readonly api = inject(ApiClient);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifier = inject(Notifier);
  private readonly requestOpener = inject(LeaveRequestOpener);
  private readonly departments = inject(DepartmentsStore);
  private readonly positions = inject(PositionsStore);
  private readonly isHr = hasHrPermissions(inject(AuthService).user()?.role);

  protected readonly today = getCompanyToday();
  private readonly currentYear = Number(this.today.slice(0, 4));
  protected readonly firstMonth = `${String(this.currentYear - 1)}-01`;
  protected readonly lastMonth = `${String(this.currentYear + 1)}-12`;
  protected readonly month = signal(this.today.slice(0, 7));
  private readonly version = signal(0);

  // The old month stays on screen while the next one loads, so the page does not jump.
  protected readonly state = toSignal(
    toObservable(computed(() => ({ month: this.month(), version: this.version() }))).pipe(
      switchMap(({ month }) =>
        this.api.get('/leave/calendar-months/{month}', { path: { month } }).pipe(
          map((value): MonthState => ({ kind: 'loaded', value, isLoading: false })),
          catchError((error: unknown) =>
            of<MonthState>({ kind: 'failed', errorKey: getErrorKey(error) }),
          ),
          startWith<MonthState>({ kind: 'loading' }),
        ),
      ),
      scan((previous: MonthState, next: MonthState): MonthState =>
        next.kind === 'loading' && previous.kind === 'loaded'
          ? { ...previous, isLoading: true }
          : next,
      ),
    ),
    { initialValue: { kind: 'loading' } satisfies MonthState },
  );

  private readonly loadedMonth = computed(() => {
    const state = this.state();
    return state.kind === 'loaded' ? state.value : null;
  });
  /** Pending leave is not on the calendar, so the user's own requests are read apart. */
  private readonly ownLeave = toSignal(
    toObservable(this.loadedMonth).pipe(
      filter((month) => month !== null),
      switchMap(({ days }) =>
        this.api
          .getPage('/me/leave-requests', {
            query: {
              status: [REQUEST_STATUSES.PENDING, REQUEST_STATUSES.APPROVED],
              from: days[0].date,
              to: days[days.length - 1].date,
              pageSize: 100,
            },
          })
          .pipe(
            map(({ items }): readonly LeavePeriod[] => items),
            // Without them each day offers a request, and the API refuses one that overlaps.
            catchError(() => of<readonly LeavePeriod[]>([])),
          ),
      ),
    ),
    { initialValue: [] },
  );
  /** An employee does not get the department and position of the others. */
  protected readonly unitFilters: readonly TableFilter[] = this.isHr
    ? [
        {
          kind: 'values',
          key: 'departmentId',
          label: 'employees.fields.department',
          options: () => toRecordOptions(this.departments.items()),
        },
        {
          kind: 'values',
          key: 'positionId',
          label: 'employees.fields.position',
          options: () => toRecordOptions(this.positions.items()),
        },
      ]
    : [];
  protected readonly units = signal<FilterValues>({});
  protected readonly activeUnitCount = computed(
    () => Object.values(this.units()).filter((ids) => ids !== undefined && ids.length > 0).length,
  );
  protected readonly pickedTags = signal<readonly CalendarTag[]>([]);
  protected readonly isFiltered = computed(
    () => this.activeUnitCount() > 0 || this.pickedTags().length > 0,
  );

  private readonly unitEvents = computed(() => {
    const month = this.loadedMonth();
    const { departmentId = [], positionId = [] } = this.units();
    return month === null ? [] : filterByUnit(listEvents(month), departmentId, positionId);
  });
  protected readonly tags = computed(() => listTags(this.unitEvents(), this.pickedTags()));
  protected readonly weeks = computed(() => {
    const month = this.loadedMonth();
    return month === null
      ? []
      : buildWeeks(month, filterByTags(this.unitEvents(), this.pickedTags()), this.ownLeave());
  });

  constructor() {
    if (this.isHr) {
      // Without them the filters have nothing to pick; the calendar itself still loads.
      merge(this.departments.load(), this.positions.load())
        .pipe(takeUntilDestroyed())
        .subscribe({ error: () => undefined });
    }
  }

  protected requestLeave(date: string): void {
    this.requestOpener
      .open(this.injector, date)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.version.update((version) => version + 1);
        },
        error: (error: unknown) => {
          this.notifier.showError(getErrorKey(error));
        },
      });
  }
}
