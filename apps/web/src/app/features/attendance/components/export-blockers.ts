import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import type { TimesheetMonth } from '@app/features/attendance/models/timesheet';

/** What HR still has to settle before the month can be exported. */
@Component({
  selector: 'app-export-blockers',
  imports: [MatIconModule, RouterLink, TranslatePipe],
  template: `
    @let missing = month().missingCheckOuts;
    @if (total() > 0) {
      <section class="task-card">
        <p class="title" role="status">
          <mat-icon aria-hidden="true">pending_actions</mat-icon>
          {{ 'attendance.timesheet.blocked' | translate: { count: total() } }}
        </p>
        <ul>
          @for (request of requests(); track request.name) {
            <li>
              <a class="row" [routerLink]="'/approvals/' + request.name">
                <span>{{ 'attendance.timesheet.pending.' + request.name | translate }}</span>
                <span class="count">{{ request.count }}</span>
                <mat-icon aria-hidden="true">chevron_right</mat-icon>
              </a>
            </li>
          }
          @if (missing.length > 0) {
            <li>
              <button
                class="row"
                type="button"
                [attr.aria-expanded]="isOpen()"
                (click)="isOpen.set(!isOpen())"
              >
                <span>{{ 'attendance.timesheet.missingCheckOuts' | translate }}</span>
                <span class="count">{{ missing.length }}</span>
                <mat-icon aria-hidden="true">{{
                  isOpen() ? 'expand_less' : 'expand_more'
                }}</mat-icon>
              </button>
              @if (isOpen()) {
                <ul class="days">
                  @for (item of missing; track item.employeeId + item.date) {
                    <li>
                      <a
                        class="row"
                        [routerLink]="['/timesheets', item.employeeId]"
                        [queryParams]="{ month: month().month }"
                      >
                        <span>{{ item.fullName }}</span>
                        <span class="count">{{ item.date }}</span>
                        <mat-icon aria-hidden="true">chevron_right</mat-icon>
                      </a>
                    </li>
                  }
                </ul>
              }
            </li>
          }
        </ul>
      </section>
    } @else if (month().canExport) {
      <div class="task-card">
        <p class="title ready" role="status">
          <mat-icon aria-hidden="true">check_circle</mat-icon>
          {{ 'attendance.timesheet.ready' | translate }}
        </p>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExportBlockers {
  readonly month = input.required<TimesheetMonth>();

  /** Closed again when another month opens. */
  protected readonly isOpen = linkedSignal({
    source: () => this.month().month,
    computation: () => false,
  });

  protected readonly requests = computed(() => {
    const { pendingCorrections, pendingOvertime, pendingLeave } = this.month();
    return [
      { name: 'corrections', count: pendingCorrections },
      { name: 'overtime', count: pendingOvertime },
      { name: 'leave', count: pendingLeave },
    ].filter(({ count }) => count > 0);
  });

  protected readonly total = computed(() =>
    this.requests().reduce((sum, { count }) => sum + count, this.month().missingCheckOuts.length),
  );
}
