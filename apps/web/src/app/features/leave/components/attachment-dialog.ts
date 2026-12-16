import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_MAX_BYTES,
  getAttachmentContentType,
} from '@app/features/leave/models/leave';

export interface AttachmentDialogData {
  /** Translation key: add or replace. */
  readonly title: string;
  /** Sends the chosen file, which has passed the checks below, with its content type. */
  readonly upload: (
    file: File,
    contentType: NonNullable<ReturnType<typeof getAttachmentContentType>>,
  ) => Observable<unknown>;
}

/** Adds or replaces the file of a leave request. Closes with true once it is saved. */
@Component({
  selector: 'app-attachment-dialog',
  host: { class: 'dialog-small' },
  imports: [Busy, MatButtonModule, MatDialogModule, MatIconModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ data.title | translate }}</h2>
    <mat-dialog-content>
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
          {{ 'leave.attachments.chooseFile' | translate }}
        </button>
        <span class="file-name">
          @if (file(); as chosen) {
            {{ chosen.name }}
          } @else {
            <span class="muted">{{ 'leave.attachments.fileHint' | translate }}</span>
          }
        </span>
      </div>
      @if (fileErrorKey(); as key) {
        <p class="file-error" role="alert">{{ key | translate }}</p>
      }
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
  styleUrl: './attachment-dialog.scss',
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

  protected choose(files: FileList | null): void {
    const file = files?.item(0) ?? null;
    this.file.set(file);
    this.fileErrorKey.set(file === null ? null : this.checkFile(file));
  }

  protected upload(): void {
    const file = this.file();
    if (file === null) {
      this.fileErrorKey.set('validation.required');
      return;
    }
    const contentType = getAttachmentContentType(file.name);
    if (contentType === null || this.fileErrorKey() !== null) return;
    this.busy.set(true);
    this.data
      .upload(file, contentType)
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

  /** The same rules as the API and S3, so a wrong file is refused before it is sent. */
  private checkFile(file: File): string | null {
    if (getAttachmentContentType(file.name) === null) {
      return 'leave.attachments.fileType';
    }
    return file.size > ATTACHMENT_MAX_BYTES ? 'validation.fileSize' : null;
  }
}
