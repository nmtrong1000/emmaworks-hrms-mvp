import { DOCUMENT_TYPES } from '@app/core/api/enums';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { FilePicker } from '@app/shared/components/file-picker';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { required } from '@app/shared/validators';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_MAX_BYTES,
  type ChosenDocument,
  type DocumentType,
  formatFileSize,
  getDocumentContentType,
} from '@app/features/employees/models/employee-document';

export interface DocumentUploadDialogData {
  /** Translation keys. */
  readonly title: string;
  readonly confirm: string;
  readonly save: (document: ChosenDocument) => Observable<unknown>;
}

@Component({
  selector: 'app-document-upload-dialog',
  host: { class: 'dialog-small' },
  imports: [
    Busy,
    FilePicker,
    ServerError,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="upload()">
      <h2 mat-dialog-title>{{ data.title | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field>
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

        <app-file-picker
          [label]="'employees.documents.file' | translate"
          [hint]="'employees.documents.fileHint' | translate"
          [accept]="accept"
          [fileName]="fileName()"
          [errorKey]="fileErrorKey()"
          [disabled]="busy()"
          (fileChosen)="choose($event)"
        />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ data.confirm | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentUploadDialog {
  protected readonly data = inject<DocumentUploadDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<DocumentUploadDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly types = Object.values(DOCUMENT_TYPES);
  protected readonly accept = DOCUMENT_ACCEPT;
  protected readonly file = signal<File | null>(null);
  protected readonly fileName = computed(() => {
    const file = this.file();
    return file === null ? null : `${file.name} · ${formatFileSize(file.size)}`;
  });
  protected readonly fileErrorKey = signal<string | null>(null);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    type: this.formBuilder.control<DocumentType | ''>('', required),
  });

  protected choose(file: File): void {
    this.file.set(file);
    this.fileErrorKey.set(this.checkFile(file));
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
    this.data
      .save({ type, file, contentType })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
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
