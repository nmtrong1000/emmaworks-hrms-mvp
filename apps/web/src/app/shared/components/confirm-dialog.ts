import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

export interface ConfirmDialogData {
  /** Translation keys. */
  readonly title: string;
  readonly message: string;
  readonly confirm: string;
  readonly parameters?: Readonly<Record<string, string>>;
}

/** Asks the user to confirm an action; closes with true when confirmed. */
@Component({
  selector: 'app-confirm-dialog',
  host: { class: 'dialog-small' },
  imports: [MatButtonModule, MatDialogModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ data.title | translate: data.parameters }}</h2>
    <mat-dialog-content>{{ data.message | translate: data.parameters }}</mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false">
        {{ 'common.actions.cancel' | translate }}
      </button>
      <button mat-flat-button type="button" [mat-dialog-close]="true">
        {{ data.confirm | translate }}
      </button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
