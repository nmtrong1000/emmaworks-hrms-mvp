import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { StatusChip } from '@app/shared/components/status-chip';
import {
  ATTENDANCE_STATUS_TONE,
  type AttendanceDay,
} from '@app/features/attendance/models/attendance';

/**
 * The status of a day as chips (BRD 5.2): the status, and "late" beside it when the check-in was
 * after the shift start. A day off with no check-in shows its name.
 */
@Component({
  selector: 'app-attendance-status',
  imports: [StatusChip, TranslatePipe],
  template: `
    @let current = day();
    @if (current.status === 'OFF' && current.dayName !== null) {
      <app-status-chip [tone]="tone()" [label]="current.dayName" />
    } @else {
      <app-status-chip [tone]="tone()" [label]="labelKey() | translate" />
    }
    @if (current.late) {
      <app-status-chip tone="pending" [label]="'attendance.status.LATE' | translate" />
    }
  `,
  styleUrl: './attendance-status.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceStatus {
  readonly day = input.required<AttendanceDay>();

  protected readonly tone = computed(() => ATTENDANCE_STATUS_TONE[this.day().status]);

  /** A rest day reads "Weekend"; every other status its own name. */
  protected readonly labelKey = computed(() => {
    const day = this.day();
    return day.status === 'OFF'
      ? `attendance.dayType.${day.dayType}`
      : `attendance.status.${day.status}`;
  });
}
