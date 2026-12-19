import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { shiftMonth } from '@app/core/i18n/date-format';
import { MonthPicker } from './month-picker';

@Component({
  selector: 'app-month-nav',
  imports: [MatButtonModule, MatIconModule, MonthPicker, TranslatePipe],
  template: `
    <button
      mat-icon-button
      type="button"
      [disabled]="month() <= firstMonth()"
      [attr.aria-label]="'common.month.previous' | translate"
      (click)="move(-1)"
    >
      <mat-icon>chevron_left</mat-icon>
    </button>
    <app-month-picker
      [month]="month()"
      [firstMonth]="firstMonth()"
      [lastMonth]="lastMonth()"
      (picked)="picked.emit($event)"
    />
    <button
      mat-icon-button
      type="button"
      [disabled]="month() >= lastMonth()"
      [attr.aria-label]="'common.month.next' | translate"
      (click)="move(1)"
    >
      <mat-icon>chevron_right</mat-icon>
    </button>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 4px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthNav {
  readonly month = input.required<string>();
  readonly firstMonth = input.required<string>();
  readonly lastMonth = input.required<string>();
  readonly picked = output<string>();

  protected move(by: -1 | 1): void {
    this.picked.emit(shiftMonth(this.month(), by));
  }
}
