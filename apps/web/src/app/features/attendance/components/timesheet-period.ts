import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { StatusChip } from '@app/shared/components/status-chip';
import type { TimesheetMonth } from '@app/features/attendance/models/timesheet';

@Component({
  selector: 'app-timesheet-period',
  imports: [StatusChip, TranslatePipe],
  template: `
    @let current = period();
    @if (current.countedTo === null) {
      <app-status-chip tone="pending" [label]="'attendance.timesheet.nothingCounted' | translate" />
    } @else if (current.provisional) {
      <app-status-chip
        tone="pending"
        [label]="'attendance.timesheet.provisional' | translate: { date: current.countedTo }"
      />
    }
    <span>{{ 'attendance.timesheet.period' | translate: current }}</span>
    <span>{{
      'attendance.timesheet.monthWorkingDays' | translate: { count: current.monthWorkingDays }
    }}</span>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      margin-bottom: 16px;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimesheetPeriod {
  readonly period =
    input.required<
      Pick<TimesheetMonth, 'countedTo' | 'from' | 'monthWorkingDays' | 'provisional' | 'to'>
    >();
}
