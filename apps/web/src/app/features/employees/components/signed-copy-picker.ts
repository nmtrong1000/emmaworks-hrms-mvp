import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { FilePicker } from '@app/shared/components/file-picker';
import {
  SIGNED_COPY_ACCEPT,
  type SignedCopySelection,
  selectSignedCopy,
} from '@app/features/employees/models/contract';
import { formatFileSize } from '@app/features/employees/models/employee-document';

@Component({
  selector: 'app-signed-copy-picker',
  imports: [FilePicker, TranslatePipe],
  template: `
    @let current = selection();
    <app-file-picker
      [label]="'employees.contracts.signedCopyFile' | translate"
      [hint]="'employees.contracts.signedCopyHint' | translate"
      [accept]="accept"
      [fileName]="
        current.kind === 'chosen'
          ? current.signedCopy.file.name + ' · ' + formatSize(current.signedCopy.file.size)
          : null
      "
      [errorKey]="current.kind === 'refused' ? current.errorKey : null"
      [disabled]="busy()"
      (fileChosen)="choose($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignedCopyPicker {
  readonly busy = input(false);
  readonly selection = model<SignedCopySelection>({ kind: 'none' });

  protected readonly accept = SIGNED_COPY_ACCEPT;
  protected readonly formatSize = formatFileSize;

  protected choose(file: File): void {
    this.selection.set(selectSignedCopy(file));
  }
}
