import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { Avatar } from '@app/shared/components/avatar';
import { getThemedColor } from '@app/shared/components/color-dot';
import {
  type CalendarEvent,
  type CalendarEventKind,
  CALENDAR_EVENT_KINDS,
} from '@app/features/leave/models/leave-calendar';

const KIND_ICONS = {
  LEAVE: 'beach_access',
  DAY_OFF: 'flag',
  MAKE_UP_DAY: 'work',
  BIRTHDAY: 'cake',
} as const satisfies Record<CalendarEventKind, string>;

/** An event in two lines, what it is and its name, beside the avatar of its employee. */
@Component({
  selector: 'app-calendar-event-label',
  imports: [Avatar, MatIconModule, TranslatePipe],
  template: `
    @if (!isNamedDay()) {
      <app-avatar class="start" [name]="event().name" />
    }
    <div class="text">
      <span class="kind">
        @if (hasKindIcon()) {
          <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
        }
        <span>{{
          event().leaveTypeName ?? ('leave.calendar.kinds.' + event().kind | translate)
        }}</span>
      </span>
      <span class="name">{{ event().name }}</span>
    </div>
  `,
  host: {
    '[style.--event-color]': 'themedColor()',
    '[class.named-day]': 'isNamedDay()',
  },
  styleUrl: './calendar-event-label.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarEventLabel {
  readonly event = input.required<CalendarEvent>();

  protected readonly themedColor = computed(() => getThemedColor(this.event().color));
  protected readonly icon = computed(() => KIND_ICONS[this.event().kind]);
  protected readonly isNamedDay = computed(() => {
    const { kind } = this.event();
    return kind === CALENDAR_EVENT_KINDS.DAY_OFF || kind === CALENDAR_EVENT_KINDS.MAKE_UP_DAY;
  });
  /** Leave is the usual event, so only the other kinds stand out with an icon. */
  protected readonly hasKindIcon = computed(() => this.event().kind !== CALENDAR_EVENT_KINDS.LEAVE);
}
