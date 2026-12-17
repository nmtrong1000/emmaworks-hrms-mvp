import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import type { CalendarCell } from '@app/features/leave/models/leave-calendar';
import { CalendarEventList } from './calendar-event-list';

@Component({
  selector: 'app-calendar-day-dialog',
  host: { class: 'dialog-small' },
  imports: [CalendarEventList, MatButtonModule, MatDialogModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ day.date }}</h2>
    <mat-dialog-content>
      <app-calendar-event-list [events]="day.events" />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="undefined">
        {{ 'common.actions.close' | translate }}
      </button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarDayDialog {
  protected readonly day = inject<CalendarCell>(MAT_DIALOG_DATA);
}
