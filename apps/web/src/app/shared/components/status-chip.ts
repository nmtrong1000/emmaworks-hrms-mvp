import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type StatusTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

/** A status as a filled chip with a dot and its translated label, never by color alone. */
@Component({
  selector: 'app-status-chip',
  template: `<span class="chip" [class]="tone()"
    ><span class="dot" aria-hidden="true"></span>{{ label() }}</span
  >`,
  styleUrl: './status-chip.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusChip {
  readonly tone = input.required<StatusTone>();
  readonly label = input.required<string>();
}
