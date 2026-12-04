import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The status colors of apps/web/docs/DESIGN.md. */
export type StatusTone = 'pending' | 'approved' | 'rejected' | 'cancelled';

/** A status as a filled chip with a dot and its translated label, never by color alone. */
@Component({
  selector: 'app-status-chip',
  template: `<span class="chip" [class]="tone()"
    ><span class="dot" aria-hidden="true"></span>{{ label() }}</span
  >`,
  styles: `
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 10px;
      border-radius: 6px;
      font: var(--mat-sys-label-medium);
      white-space: nowrap;
    }
    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
    }
    .pending {
      background: light-dark(#ffefc2, #4a3a00);
      color: light-dark(#5c4300, #ffdf8a);
    }
    .approved {
      background: light-dark(#c8f0d0, #0f3d1c);
      color: light-dark(#0b5121, #a6e8b4);
    }
    .rejected {
      background: light-dark(#ffdad6, #690005);
      color: light-dark(#93000a, #ffdad6);
    }
    .cancelled {
      background: light-dark(#e3e3e8, #34343a);
      color: light-dark(#46464f, #c6c5d0);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusChip {
  readonly tone = input.required<StatusTone>();
  /** Already translated. */
  readonly label = input.required<string>();
}
