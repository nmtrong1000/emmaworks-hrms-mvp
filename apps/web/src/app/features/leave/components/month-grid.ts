import { BreakpointObserver } from '@angular/cdk/layout';
import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  type ConnectedPosition,
  OverlayModule,
} from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import { ColorDot, getThemedColor } from '@app/shared/components/color-dot';
import { PHONE_LAYOUT } from '@app/shared/components/filter-button';
import {
  type CalendarCell,
  type CalendarEvent,
  type CalendarWeek,
  WEEKDAYS,
} from '@app/features/leave/models/leave-calendar';
import { CalendarDayCard } from './calendar-day-card';
import { CalendarEventLabel } from './calendar-event-label';

const MAX_DOTS = 3;
const CARD_GAP = 8;

/** Beside the day when there is room, otherwise under or over it. */
const CARD_POSITIONS: ConnectedPosition[] = [
  { originX: 'end', originY: 'top', overlayX: 'start', overlayY: 'top', offsetX: CARD_GAP },
  { originX: 'end', originY: 'bottom', overlayX: 'start', overlayY: 'bottom', offsetX: CARD_GAP },
  { originX: 'start', originY: 'top', overlayX: 'end', overlayY: 'top', offsetX: -CARD_GAP },
  { originX: 'start', originY: 'bottom', overlayX: 'end', overlayY: 'bottom', offsetX: -CARD_GAP },
  { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: CARD_GAP },
  { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -CARD_GAP },
];
/** The card places itself at the bottom of the screen, so nothing may move its overlay. */
const SHEET_POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'top' },
];

@Component({
  selector: 'app-month-grid',
  imports: [CalendarDayCard, CalendarEventLabel, ColorDot, OverlayModule, TranslatePipe],
  templateUrl: './month-grid.html',
  styleUrl: './month-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthGrid {
  readonly weeks = input.required<readonly CalendarWeek[]>();
  readonly today = input.required<string>();
  readonly isFiltered = input.required<boolean>();
  /** The day the user wants leave from. */
  readonly leaveRequested = output<string>();

  protected readonly weekdays = WEEKDAYS;
  protected readonly getThemedColor = getThemedColor;

  private readonly cells = computed(() => this.weeks().flatMap(({ cells }) => cells));
  protected readonly firstDate = computed(() => this.cells()[0]?.date ?? '');
  protected readonly lastDate = computed(() => this.cells().at(-1)?.date ?? '');
  private readonly openDate = signal<string | null>(null);
  protected readonly openCell = computed(
    () => this.cells().find(({ date }) => date === this.openDate()) ?? null,
  );

  private readonly origins = viewChildren(CdkOverlayOrigin);
  protected readonly openOrigin = computed(() => {
    const cell = this.openCell();
    return cell === null ? null : (this.origins()[this.cells().indexOf(cell)] ?? null);
  });

  protected readonly isPhone = toSignal(
    inject(BreakpointObserver)
      .observe(PHONE_LAYOUT)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly positions = computed(() =>
    this.isPhone() ? SHEET_POSITIONS : CARD_POSITIONS,
  );
  private readonly overlay = viewChild(CdkConnectedOverlay);

  constructor() {
    // Each day gives the card another height, which decides where it fits.
    afterRenderEffect(() => {
      if (this.openCell() !== null) {
        this.overlay()?.overlayRef.updatePosition();
      }
    });
  }

  protected open(date: string): void {
    this.openDate.set(date);
  }

  protected close(): void {
    this.openDate.set(null);
  }

  protected move(by: -1 | 1): void {
    const cells = this.cells();
    const index = cells.findIndex(({ date }) => date === this.openDate());
    this.openDate.set(cells[index + by]?.date ?? null);
  }

  protected requestLeave(date: string): void {
    this.close();
    this.leaveRequested.emit(date);
  }

  /** The number of a holiday already has its color. */
  protected listDots({ events, namedDay }: CalendarCell): readonly CalendarEvent[] {
    return events.filter((event) => event !== namedDay).slice(0, MAX_DOTS);
  }

  protected getDayNumber(date: string): number {
    return Number(date.slice(8));
  }
}
