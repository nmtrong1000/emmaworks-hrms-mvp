import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The status colors of apps/web/docs/DESIGN.md. */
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
  /** Already translated. */
  readonly label = input.required<string>();
}
