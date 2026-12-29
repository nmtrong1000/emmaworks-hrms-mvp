import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { FilePicker } from '@app/shared/components/file-picker';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ATTACHMENT_ACCEPT, findAttachmentError } from '@app/features/leave/models/leave';

export interface AttachmentDialogData {
  readonly title: string;
  readonly upload: (file: File) => Observable<unknown>;
}

@Component({
  selector: 'app-attachment-dialog',
  host: { class: 'dialog-small' },
  imports: [Busy, FilePicker, MatButtonModule, MatDialogModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ data.title | translate }}</h2>
    <mat-dialog-content>
      <app-file-picker
        [label]="'leave.attachments.file' | translate"
        [hint]="'leave.attachments.fileHint' | translate"
        [accept]="accept"
        [fileName]="file()?.name ?? null"
        [errorKey]="fileErrorKey()"
        [disabled]="busy()"
        (fileChosen)="choose($event)"
      />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
        {{ 'common.actions.cancel' | translate }}
      </button>
      <button
        mat-flat-button
        type="button"
        [appBusy]="busy()"
        [disabled]="busy()"
        (click)="upload()"
      >
        {{ 'common.actions.upload' | translate }}
      </button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttachmentDialog {
  protected readonly data = inject<AttachmentDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<AttachmentDialog, true>>(MatDialogRef);
  private readonly errorToast = inject(FormErrorToast);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly accept = ATTACHMENT_ACCEPT;
  protected readonly file = signal<File | null>(null);
  protected readonly fileErrorKey = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected choose(file: File): void {
    this.file.set(file);
    this.fileErrorKey.set(findAttachmentError(file));
  }

  protected upload(): void {
    const file = this.file();
    if (file === null) {
      this.fileErrorKey.set('validation.required');
      return;
    }
    if (this.fileErrorKey() !== null) return;
    this.busy.set(true);
    this.data
      .upload(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error);
        },
      });
  }
}
