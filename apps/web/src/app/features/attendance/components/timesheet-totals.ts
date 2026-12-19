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
  `,
  styleUrl: './timesheet-totals.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimesheetTotals {
  readonly timesheet = input.required<Timesheet>();
  protected readonly groups = TOTAL_GROUPS;
}
