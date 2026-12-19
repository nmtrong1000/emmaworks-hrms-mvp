import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import type { components } from '@app/core/api/schema';

@Component({
  selector: 'app-leave-chip',
  imports: [MatIconModule, TranslatePipe],
  template: `
    <mat-icon aria-hidden="true">beach_access</mat-icon>
    {{ type() }} · {{ 'enums.LeaveDayPart.' + part() | translate }}
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 8px;
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      font: var(--mat-sys-label-medium);
      white-space: nowrap;
    }
    mat-icon {
      width: 16px;
      height: 16px;
      font-size: 16px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveChip {
  readonly type = input.required<string>();
  readonly part = input.required<components['schemas']['LeaveDayPart']>();
}
