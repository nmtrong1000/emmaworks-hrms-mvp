import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, catchError, map, of, scan, startWith, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { AuthService } from '@app/core/auth/auth.service';
import { getCompanyToday, shiftMonth } from '@app/core/i18n/date-format';
import { createDialogConfig } from '@app/core/ui/notifier';
import { ColorDot } from '@app/shared/components/color-dot';
import { CalendarDayDialog } from '@app/features/leave/components/calendar-day-dialog';
import { MonthGrid } from '@app/features/leave/components/month-grid';
import { MonthPicker } from '@app/features/leave/components/month-picker';
import {
  type CalendarCell,
  type CalendarMonth,
  KIND_COLORS,
  buildWeeks,
  listLegendTypes,
} from '@app/features/leave/models/leave-calendar';
import { LeaveTypesStore } from '@app/features/leave/services/leave-types-store';

type MonthState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly value: CalendarMonth; readonly isLoading: boolean }
  | { readonly kind: 'failed'; readonly errorKey: string };

@Component({
  selector: 'app-leave-calendar-page',
  imports: [
    ColorDot,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MonthGrid,
    MonthPicker,
    TranslatePipe,
  ],
  templateUrl: './leave-calendar-page.html',
  styleUrl: './leave-calendar-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveCalendarPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly leaveTypesStore = inject(LeaveTypesStore);
  private readonly isHr = inject(AuthService).user()?.role === 'HR';

  protected readonly today = getCompanyToday();
  private readonly currentMonth = this.today.slice(0, 7);
  private readonly currentYear = Number(this.today.slice(0, 4));
  protected readonly firstMonth = `${String(this.currentYear - 1)}-01`;
  protected readonly lastMonth = `${String(this.currentYear + 1)}-12`;
  protected readonly month = signal(this.currentMonth);

  // The old month stays on screen while the next one loads, so the page does not jump.
  protected readonly state = toSignal(
    toObservable(this.month).pipe(
      switchMap((month) =>
        this.api.get('/leave-calendar-months/{month}', { path: { month } }).pipe(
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
  protected readonly weeks = computed(() => {
    const month = this.loadedMonth();
    return month === null ? [] : buildWeeks(month);
  });
  protected readonly kindColors = KIND_COLORS;
  protected readonly legendKinds = this.isHr
    ? (['DAY_OFF', 'MAKE_UP_DAY', 'BIRTHDAY'] as const)
    : (['LEAVE', 'DAY_OFF', 'MAKE_UP_DAY', 'BIRTHDAY'] as const);
  protected readonly legendTypes = computed(() =>
    this.isHr ? listLegendTypes(this.leaveTypesStore.items(), this.loadedMonth()) : [],
  );

  constructor() {
    if (this.isHr) {
      this.leaveTypesStore
        .load()
        .pipe(
          catchError(() => EMPTY),
          takeUntilDestroyed(),
        )
        .subscribe();
    }
  }

  protected move(by: -1 | 1): void {
    this.month.set(shiftMonth(this.month(), by));
  }

  protected openToday(): void {
    this.month.set(this.currentMonth);
  }

  protected openDay(day: CalendarCell): void {
    this.dialog.open(CalendarDayDialog, createDialogConfig(day, this.injector));
  }
}
