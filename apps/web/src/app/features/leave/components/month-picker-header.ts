import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCalendar } from '@angular/material/datepicker';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

/** Replaces Material's header, whose title opens the days of a month. */
@Component({
  selector: 'app-month-picker-header',
  imports: [MatButtonModule, MatIconModule, TranslatePipe],
  template: `
    <button
      mat-icon-button
      type="button"
      [disabled]="year === calendar.minDate?.getFullYear()"
      [attr.aria-label]="'leave.calendar.previousYear' | translate"
      (click)="move(-1)"
    >
      <mat-icon>chevron_left</mat-icon>
    </button>
    <span class="year" aria-live="polite">{{ year }}</span>
    <button
      mat-icon-button
      type="button"
      [disabled]="year === calendar.maxDate?.getFullYear()"
      [attr.aria-label]="'leave.calendar.nextYear' | translate"
      (click)="move(1)"
    >
      <mat-icon>chevron_right</mat-icon>
    </button>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 8px 0;
    }
    .year {
      font: var(--mat-sys-title-medium);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonthPickerHeader {
  protected readonly calendar = inject<MatCalendar<Date>>(MatCalendar);

  constructor() {
    const changeDetector = inject(ChangeDetectorRef);
    this.calendar.stateChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      changeDetector.markForCheck();
    });
  }

  protected get year(): number {
    return this.calendar.activeDate.getFullYear();
  }

  protected move(by: -1 | 1): void {
    this.calendar.activeDate = new Date(this.year + by, this.calendar.activeDate.getMonth(), 1);
  }
}
