import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ColorDot, getThemedColor } from '@app/shared/components/color-dot';
import type { CalendarEvent } from '@app/features/leave/models/leave-calendar';

@Component({
  selector: 'app-calendar-event-label',
  imports: [ColorDot, TranslatePipe],
  template: `
    @let kind = 'leave.calendar.kinds.' + event().kind | translate;
    <app-color-dot [color]="event().color" />
    <span class="text" [title]="kind + ' · ' + event().name">
      <span class="kind">{{ kind }}</span>
      <span class="name">{{ event().name }}</span>
    </span>
  `,
  host: { '[style.--event-color]': 'themedColor()' },
  styleUrl: './calendar-event-label.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarEventLabel {
  readonly event = input.required<CalendarEvent>();

  protected readonly themedColor = computed(() => getThemedColor(this.event().color));
}
