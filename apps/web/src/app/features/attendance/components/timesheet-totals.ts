import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { TimesheetPeriod } from '@app/features/attendance/components/timesheet-period';
import {
  TOTAL_GROUPS,
  type Timesheet,
  getWorkedPercent,
  isZero,
} from '@app/features/attendance/models/timesheet';

@Component({
  selector: 'app-timesheet-totals',
  imports: [MatIconModule, TimesheetPeriod, TranslatePipe],
  template: `
    @let sheet = timesheet();
    <div class="worked">
      <dl class="key-figure">
        <dt>{{ 'attendance.timesheet.totals.workedDays' | translate }}</dt>
        <dd>
          {{ sheet.workedDays }}
          <span class="of">{{
            'attendance.timesheet.ofWorkingDays' | translate: { count: sheet.workingDays }
          }}</span>
        </dd>
      </dl>
      <div class="share-bar" aria-hidden="true">
        <span [style.width.%]="workedPercent()"></span>
      </div>
      <app-timesheet-period [period]="sheet" />
    </div>
    <div class="groups">
      @for (group of groups(); track group.key) {
        <section
          class="group"
          [class.warning]="group.key === 'attention' && group.totals.length > 0"
        >
          <mat-icon>{{ group.icon }}</mat-icon>
          <h3>{{ 'attendance.timesheet.groups.' + group.key | translate }}</h3>
          @if (group.totals.length > 0) {
            <dl>
              @for (total of group.totals; track total) {
                <div>
                  <dt>{{ 'attendance.timesheet.totals.' + total | translate }}</dt>
                  <dd>
                    {{
                      'attendance.timesheet.units.' +
                        (total === 'lateArrivals' ? 'times' : (group.unit ?? 'days'))
                        | translate: { count: sheet[total] }
                    }}
                  </dd>
                </div>
              }
            </dl>
          } @else {
            <p class="muted">
              {{
                group.unit === null
                  ? ('common.none' | translate)
                  : ('attendance.timesheet.units.' + group.unit | translate: { count: 0 })
              }}
            </p>
          }
        </section>
      }
    </div>
  `,
  styleUrl: './timesheet-totals.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimesheetTotals {
  readonly timesheet = input.required<Timesheet>();

  protected readonly workedPercent = computed(() => getWorkedPercent(this.timesheet()));
  /** Only the totals that are not zero. */
  protected readonly groups = computed(() =>
    TOTAL_GROUPS.map((group) => ({
      ...group,
      totals: group.totals.filter((total) => !isZero(this.timesheet()[total])),
    })),
  );
}
