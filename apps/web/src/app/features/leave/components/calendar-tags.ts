import { A11yModule } from '@angular/cdk/a11y';
import { type ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { ColorDot } from '@app/shared/components/color-dot';
import { type CalendarTag, CALENDAR_EVENT_KINDS } from '@app/features/leave/models/leave-calendar';

// With more, the row does not fit beside the filter button.
const MAX_LEAVE_TAGS = 3;

@Component({
  selector: 'app-calendar-tags',
  imports: [A11yModule, ColorDot, MatCheckboxModule, MatIconModule, OverlayModule, TranslatePipe],
  templateUrl: './calendar-tags.html',
  styleUrl: './calendar-tags.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarTags {
  readonly tags = input.required<readonly CalendarTag[]>();
  readonly picked = input.required<readonly CalendarTag[]>();
  readonly pickedChange = output<readonly CalendarTag[]>();

  protected readonly isOpen = signal(false);
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
  ];

  private readonly pickedKeys = computed(() => new Set(this.picked().map(({ key }) => key)));
  protected readonly others = computed(() =>
    this.tags()
      .filter(({ kind }) => kind === CALENDAR_EVENT_KINDS.LEAVE)
      .slice(MAX_LEAVE_TAGS),
  );
  protected readonly shown = computed(() =>
    this.tags().filter((tag) => !this.others().includes(tag)),
  );
  protected readonly pickedOthers = computed(
    () => this.others().filter((tag) => this.isPicked(tag)).length,
  );

  protected isPicked({ key }: CalendarTag): boolean {
    return this.pickedKeys().has(key);
  }

  protected toggle(tag: CalendarTag): void {
    this.pickedChange.emit(
      this.isPicked(tag)
        ? this.picked().filter(({ key }) => key !== tag.key)
        : [...this.picked(), tag],
    );
  }
}
