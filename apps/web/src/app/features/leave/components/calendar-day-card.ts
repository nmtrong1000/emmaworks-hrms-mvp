import { A11yModule } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { Avatar } from '@app/shared/components/avatar';
import { getThemedColor } from '@app/shared/components/color-dot';
import { getFirstRequestDay } from '@app/features/leave/models/leave';
import {
  CALENDAR_EVENT_KINDS,
  type CalendarCell,
  type CalendarEvent,
  findLeaveProgress,
  findRequestObstacle,
  getWeekday,
} from '@app/features/leave/models/leave-calendar';

const MAX_STEPS = 7;

/** Everything on one day, with the days before and after one click away. */
@Component({
  selector: 'app-calendar-day-card',
  imports: [A11yModule, Avatar, MatButtonModule, MatIconModule, TranslatePipe],
  templateUrl: './calendar-day-card.html',
  styleUrl: './calendar-day-card.scss',
  host: { '[style.--day-color]': 'dayColor()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarDayCard {
  readonly day = input.required<CalendarCell>();
  readonly today = input.required<string>();
  /** The first and last day on the calendar. */
  readonly firstDate = input.required<string>();
  readonly lastDate = input.required<string>();
  readonly isFiltered = input.required<boolean>();
  readonly moved = output<-1 | 1>();
  readonly closed = output();
  readonly leaveRequested = output();

  protected readonly getThemedColor = getThemedColor;
  protected readonly weekday = computed(() => getWeekday(this.day().date));
  protected readonly dayNumber = computed(() => Number(this.day().date.slice(8)));
  protected readonly dayColor = computed(() => {
    const { namedDay } = this.day();
    return namedDay === null ? null : getThemedColor(namedDay.color);
  });
  protected readonly obstacle = computed(() => findRequestObstacle(this.day(), this.today()));
  protected readonly firstRequestDay = computed(() => getFirstRequestDay(this.today()));
  protected readonly birthdays = computed(() =>
    this.day().events.filter(({ kind }) => kind === CALENDAR_EVENT_KINDS.BIRTHDAY),
  );
  protected readonly leaves = computed(() =>
    this.day()
      .events.filter(({ kind }) => kind === CALENDAR_EVENT_KINDS.LEAVE)
      .map((event) => ({ event, progress: this.findProgress(event) })),
  );
  protected readonly emptyState = computed(() => {
    const { isWorkingDay, namedDay } = this.day();
    if (!isWorkingDay) {
      return namedDay === null
        ? { icon: 'weekend', key: 'restDay' }
        : { icon: 'flag', key: 'holiday' };
    }
    return this.isFiltered()
      ? { icon: 'filter_list', key: 'noneFiltered' }
      : { icon: 'event_available', key: 'noEvents' };
  });

  /** One step for each day, unless there are too many to tell apart. */
  private findProgress(event: CalendarEvent) {
    const progress = findLeaveProgress(event, this.day().date, this.firstDate(), this.lastDate());
    if (progress === null) return null;
    const { position, total } = progress;
    const steps =
      total > MAX_STEPS ? [] : Array.from({ length: total }, (_item, index) => index < position);
    return { position, total, steps };
  }
}
