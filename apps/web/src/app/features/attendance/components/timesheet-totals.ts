import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { TOTAL_GROUPS, type Timesheet } from '@app/features/attendance/models/timesheet';

@Component({
  selector: 'app-timesheet-totals',
  imports: [TranslatePipe],
  template: `
    @for (group of groups; track $index) {
      <dl class="figures">
        @for (total of group; track total) {
          <div [class.main]="total === 'workedDays'">
            <dt>{{ 'attendance.timesheet.totals.' + total | translate }}</dt>
            <dd>{{ timesheet()[total] }}</dd>
          </div>
        }
      </dl>
    }
    @if (timesheet().leaveDays.length > 0) {
      <h3>{{ 'attendance.timesheet.leaveTypes' | translate }}</h3>
      <dl class="leaves">
        @for (leave of timesheet().leaveDays; track leave.leaveTypeId) {
          <div>
            <dt>
              {{ leave.leaveTypeName }} ({{
                (leave.paid ? 'attendance.timesheet.paid' : 'attendance.timesheet.unpaid')
                  | translate
              }})
            </dt>
            <dd>{{ leave.days }}</dd>
          </div>
        }
      </dl>
    }
  `,
  styleUrl: './timesheet-totals.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimesheetTotals {
  readonly timesheet = input.required<Timesheet>();
  protected readonly groups = TOTAL_GROUPS;
}
