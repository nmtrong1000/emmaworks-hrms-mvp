import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { CalendarEvent } from '@app/features/leave/models/leave-calendar';
import { CalendarEventLabel } from './calendar-event-label';

@Component({
  selector: 'app-calendar-event-list',
  imports: [CalendarEventLabel],
  template: `
    <ul>
      @for (event of events(); track event.id) {
        <li>
          <app-calendar-event-label [event]="event" />
        </li>
      }
    </ul>
  `,
  styleUrl: './calendar-event-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarEventList {
  readonly events = input.required<readonly CalendarEvent[]>();
}
