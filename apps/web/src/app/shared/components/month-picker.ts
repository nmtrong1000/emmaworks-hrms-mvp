import { CdkTrapFocus } from '@angular/cdk/a11y';
import { type ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { TranslatePipe } from '@ngx-translate/core';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { MonthPickerHeader } from './month-picker-header';

@Component({
  selector: 'app-month-picker',
  imports: [CdkTrapFocus, MatButtonModule, MatDatepickerModule, OverlayModule, TranslatePipe],
  template: `
    <button
      mat-button
      type="button"
      class="month"
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      aria-haspopup="dialog"
      [attr.aria-expanded]="isOpen()"
      [attr.aria-label]="('common.month.pick' | translate) + ', ' + month()"
      (click)="isOpen.set(true)"
    >
      {{ month() }}
    </button>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="isOpen()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayPush]="true"
      [cdkConnectedOverlayViewportMargin]="8"
      [cdkConnectedOverlayHasBackdrop]="true"
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      (backdropClick)="isOpen.set(false)"
      (detach)="isOpen.set(false)"
    >
      <div
        class="month-panel"
        role="dialog"
        [attr.aria-label]="'common.month.pick' | translate"
        cdkTrapFocus
        cdkTrapFocusAutoCapture
      >
        <mat-calendar
          startView="year"
          [headerComponent]="header"
          [startAt]="value()"
          [selected]="value()"
          [minDate]="min()"
          [maxDate]="max()"
          (monthSelected)="pick($event)"
        />
      </div>
    </ng-template>
  `,
  styles: `
    .month {
      --mat-button-text-horizontal-padding: 8px;
      --mat-button-text-label-text-color: var(--mat-sys-on-surface);
      // The page can make the month larger.
      font: var(--month-font, var(--mat-sys-title-medium));
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    .month-panel {
      width: 296px;
      border-radius: 16px;
      background: var(--mat-sys-surface-container-high);
      box-shadow: var(--mat-sys-level2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthPicker {
  readonly month = input.required<string>();
  readonly firstMonth = input.required<string>();
  readonly lastMonth = input.required<string>();
  readonly picked = output<string>();

  protected readonly isOpen = signal(false);
  protected readonly header = MonthPickerHeader;
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 4 },
  ];
  protected readonly value = computed(() => fromDay(`${this.month()}-01`));
  protected readonly min = computed(() => fromDay(`${this.firstMonth()}-01`));
  protected readonly max = computed(() => fromDay(`${this.lastMonth()}-01`));

  protected pick(date: Date): void {
    this.isOpen.set(false);
    this.picked.emit(toDay(date).slice(0, 7));
  }
}
