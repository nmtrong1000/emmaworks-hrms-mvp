import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import type { EmployeeTimesheet } from '@app/features/attendance/models/timesheet';

/** The days of leave on which the employee checked in, each with a link to its leave request. */
@Component({
  selector: 'app-leave-check-ins',
  imports: [MatIconModule, RouterLink, TranslatePipe],
  template: `
    @if (days().length > 0) {
      <section class="task-card">
        <button
          class="title"
          type="button"
          [attr.aria-expanded]="isOpen()"
          (click)="isOpen.set(!isOpen())"
        >
          <mat-icon aria-hidden="true">event_busy</mat-icon>
          <span>{{ 'attendance.timesheet.checkedInOnLeave' | translate }}</span>
          <span class="count">{{ days().length }}</span>
          <mat-icon aria-hidden="true">{{ isOpen() ? 'expand_less' : 'expand_more' }}</mat-icon>
        </button>
        @if (isOpen()) {
          <p class="hint">{{ 'attendance.timesheet.checkedInOnLeaveHint' | translate }}</p>
          <ul>
            @for (day of days(); track day.date) {
              <li>
                <a
                  class="row"
                  routerLink="/approvals/leave"
                  [queryParams]="{
                    q: value().timesheet.employeeCode,
                    searchField: 'employeeCode',
                    from: day.date,
                    to: day.date,
                    status: '',
                  }"
                >
                  <span>{{ day.date }}</span>
                  <span class="count">{{ day.leaveType }}</span>
                  <mat-icon aria-hidden="true">chevron_right</mat-icon>
                </a>
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveCheckIns {
  readonly value = input.required<EmployeeTimesheet>();

  /** Closed again when another month opens. */
  protected readonly isOpen = linkedSignal({
    source: () => this.value().timesheet.month,
    computation: () => false,
  });

  protected readonly days = computed(() => {
    const { timesheet, days } = this.value();
    return timesheet.checkedInOnLeaveDates.map((date) => ({
      date,
      leaveType: days.find((day) => day.date === date)?.leaves[0]?.leaveTypeName ?? '',
    }));
  });
}
