import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ColorDot } from '@app/shared/components/color-dot';
import type { CalendarCell, CalendarWeek } from '@app/features/leave/models/leave-calendar';
import { CalendarEventLabel } from './calendar-event-label';

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
const MAX_DOTS = 3;

@Component({
  selector: 'app-month-grid',
  imports: [CalendarEventLabel, ColorDot, TranslatePipe],
  templateUrl: './month-grid.html',
  styleUrl: './month-grid.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthGrid {
  readonly weeks = input.required<readonly CalendarWeek[]>();
  readonly today = input.required<string>();
  readonly dayOpened = output<CalendarCell>();

  protected readonly weekdays = WEEKDAYS;
  protected readonly maxDots = MAX_DOTS;

  protected getDayNumber(date: string): number {
    return Number(date.slice(8));
  }
}
