import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import type { ListState } from '@app/core/api/list-state';
import type { ShiftAssignment } from '@app/features/employees/models/shift-assignment';

let nextId = 0;

@Component({
  selector: 'app-employee-shifts',
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule, TranslatePipe],
  template: `
    <section class="form-card" [attr.aria-labelledby]="headingId">
      <div class="section-head">
        <h2 class="form-title" [id]="headingId">
          {{ 'employees.employeeShifts.title' | translate }}
        </h2>
        @if (canManage()) {
          <button mat-stroked-button type="button" [disabled]="busy()" (click)="changeClick.emit()">
            <mat-icon>event_repeat</mat-icon>
            {{ 'employees.employeeShifts.change' | translate }}
          </button>
        }
      </div>

      @if (errorKey(); as key) {
        <p class="page-notice error" role="alert">{{ key | translate }}</p>
      }
      @let current = state();
      @if (current.kind === 'failed') {
        <p class="page-notice error" role="alert">{{ current.errorKey | translate }}</p>
      } @else if (current.kind === 'loading') {
        <mat-progress-bar mode="indeterminate" />
      } @else if (current.items.length === 0) {
        <p class="muted">{{ 'employees.employeeShifts.none' | translate }}</p>
      } @else {
        <ul class="shifts">
          @for (assignment of current.items; track assignment.id) {
            <li>
              <span class="shift-text">
                <span class="shift-name">
                  {{ assignment.shiftName }}
                  <span class="time">{{ assignment.startTime }}–{{ assignment.endTime }}</span>
                </span>
                <span class="muted">
                  {{
                    'employees.employeeShifts.from' | translate: { date: assignment.effectiveFrom }
                  }}
                  @if (assignment.id === currentId()) {
                    · {{ 'employees.employeeShifts.current' | translate }}
                  } @else if (assignment.effectiveFrom > today()) {
                    · {{ 'employees.employeeShifts.upcoming' | translate }}
                  }
                </span>
              </span>
              @if (canManage() && assignment.effectiveFrom > today()) {
                <button
                  mat-button
                  type="button"
                  [disabled]="busy()"
                  (click)="deleteClick.emit(assignment)"
                >
                  {{ 'common.actions.delete' | translate }}
                </button>
              }
            </li>
          }
        </ul>
      }
    </section>
  `,
  styleUrl: './employee-shifts.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeShifts {
  readonly state = input.required<ListState<ShiftAssignment>>();
  readonly today = input.required<string>();
  readonly canManage = input(false);
  readonly busy = input(false);
  readonly errorKey = input<string | null>(null);

  readonly changeClick = output();
  readonly deleteClick = output<ShiftAssignment>();

  protected readonly headingId = `shifts-${++nextId}`;

  protected readonly currentId = computed(() => {
    const current = this.state();
    return current.kind === 'loaded'
      ? current.items.find((assignment) => assignment.effectiveFrom <= this.today())?.id
      : undefined;
  });
}
