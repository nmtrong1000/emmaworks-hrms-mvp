import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import {
  SIGNED_COPY_ACCEPT,
  type SignedCopySelection,
  selectSignedCopy,
} from '@app/features/employees/models/contract';
import { formatFileSize } from '@app/features/employees/models/employee-document';

@Component({
  selector: 'app-signed-copy-picker',
  imports: [MatButtonModule, MatIconModule, TranslatePipe],
  template: `
    @let current = selection();
    <div class="file">
      <input
        #picker
        class="file-input"
        type="file"
        [accept]="accept"
        (change)="choose(picker.files)"
      />
      <button mat-stroked-button type="button" [disabled]="busy()" (click)="picker.click()">
        <mat-icon>attach_file</mat-icon>
        {{ 'employees.documents.chooseFile' | translate }}
      </button>
      <span class="file-name">
        @if (current.kind === 'chosen') {
          {{ current.signedCopy.file.name }} · {{ formatSize(current.signedCopy.file.size) }}
        } @else {
          <span class="muted">{{ 'employees.contracts.signedCopyHint' | translate }}</span>
        }
      </span>
    </div>
    @if (current.kind === 'refused') {
      <p class="file-error" role="alert">{{ current.errorKey | translate }}</p>
    }
  `,
  styleUrl: './signed-copy-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignedCopyPicker {
  readonly busy = input(false);
  readonly selection = model<SignedCopySelection>({ kind: 'none' });

  protected readonly accept = SIGNED_COPY_ACCEPT;
  protected readonly formatSize = formatFileSize;

  protected choose(files: FileList | null): void {
    this.selection.set(selectSignedCopy(files?.item(0) ?? null));
  }
}
