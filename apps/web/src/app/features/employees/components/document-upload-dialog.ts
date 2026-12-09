import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { required } from '@app/shared/validators';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPES,
  type DocumentType,
  type EmployeeDocument,
  formatFileSize,
  getDocumentContentType,
} from '@app/features/employees/models/employee-document';
import { DocumentsStore } from '@app/features/employees/services/documents-store';

export interface DocumentUploadDialogData {
  readonly employeeId: string;
}

/** Uploads one document (AC-4.01). Closes with the new document. */
@Component({
  selector: 'app-document-upload-dialog',
  imports: [
    Busy,
    ServerError,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="upload()">
      <h2 mat-dialog-title>{{ 'employees.documents.uploadTitle' | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field class="field">
          <mat-label>{{ 'employees.documents.type' | translate }}</mat-label>
          <mat-select formControlName="type">
            @for (type of types; track type) {
              <mat-option [value]="type">{{ 'enums.DocumentType.' + type | translate }}</mat-option>
            }
          </mat-select>
          @if (form.controls.type.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.type" />
        </mat-form-field>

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
            @if (file(); as chosen) {
              {{ chosen.name }} · {{ size(chosen.size) }}
            } @else {
              <span class="muted">{{ 'employees.documents.fileHint' | translate }}</span>
            }
          </span>
        </div>
        @if (fileErrorKey(); as key) {
          <p class="file-error" role="alert">{{ key | translate }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ 'common.actions.upload' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .field {
      width: 100%;
    }
    .file {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }
    .file-input {
      display: none;
    }
    .file-name {
      overflow-wrap: anywhere;
    }
    .file-error {
      margin: 0 0 8px;
      color: var(--mat-sys-error);
      font: var(--mat-sys-body-small);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentUploadDialog {
  private readonly data = inject<DocumentUploadDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<DocumentUploadDialog, EmployeeDocument>>(MatDialogRef);
  private readonly store = inject(DocumentsStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly types = DOCUMENT_TYPES;
  protected readonly accept = DOCUMENT_ACCEPT;
  protected readonly file = signal<File | null>(null);
  protected readonly fileErrorKey = signal<string | null>(null);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    type: this.formBuilder.control<DocumentType | ''>('', required),
  });

  protected size(bytes: number): string {
    return formatFileSize(bytes);
  }

  protected choose(files: FileList | null): void {
    const file = files?.item(0) ?? null;
    this.file.set(file);
    this.fileErrorKey.set(file === null ? null : this.checkFile(file));
  }

  protected upload(): void {
    const file = this.file();
    const type = this.form.controls.type.value;
    if (file === null) {
      this.fileErrorKey.set('validation.required');
    }
    const contentType = file === null ? null : getDocumentContentType(file.name);
    if (
      this.form.invalid ||
      type === '' ||
      file === null ||
      contentType === null ||
      this.fileErrorKey() !== null
    ) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.store
      .upload(this.data.employeeId, type, file, contentType)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (document) => {
          this.dialogRef.close(document);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'employees.fields.' });
        },
      });
  }

  /** The same rules as the API and S3, so a wrong file is refused before it is sent. */
  private checkFile(file: File): string | null {
    if (getDocumentContentType(file.name) === null) {
      return 'validation.fileType';
    }
    return file.size > DOCUMENT_MAX_BYTES ? 'validation.fileSize' : null;
  }
}
