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
import { MatIconModule } from '@angular/material/icon';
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
  type UploadOutcome,
  formatFileSize,
  getDocumentContentType,
} from '@app/features/employees/models/employee-document';

export interface DocumentUploadDialogData {
  /** A translation key. */
  readonly confirm: string;
  /** Documents that the same request deletes. */
  readonly deleteCount: number;
  /** Null when each file is saved by itself. */
  readonly maxFiles: number | null;
  readonly save: (documents: readonly ChosenDocument[]) => Observable<UploadOutcome>;
}

interface PickedFile {
  readonly file: File;
  /** Null follows the type chosen for all files. */
  readonly type: DocumentType | null;
  readonly errorKey: string | null;
}

@Component({
  selector: 'app-document-upload-dialog',
  host: { class: 'dialog-medium' },
  imports: [
    Busy,
    FilePicker,
    ServerError,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './document-upload-dialog.html',
  styleUrl: './document-upload-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentUploadDialog {
  protected readonly data = inject<DocumentUploadDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<DocumentUploadDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);

  protected readonly types = Object.values(DOCUMENT_TYPES);
  protected readonly accept = DOCUMENT_ACCEPT;
  protected readonly files = signal<readonly PickedFile[]>([]);
  protected readonly isMissingFile = signal(false);
  protected readonly hasTooManyFiles = computed(
    () => this.data.maxFiles !== null && this.files().length > this.data.maxFiles,
  );
  protected readonly busy = signal(false);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    type: this.formBuilder.control<DocumentType | ''>('', required),
  });

  protected add(file: File): void {
    this.isMissingFile.set(false);
    this.files.update((files) => [...files, { file, type: null, errorKey: this.checkFile(file) }]);
  }

  protected remove(picked: PickedFile): void {
    this.files.update((files) => files.filter((item) => item !== picked));
  }

  protected setType(picked: PickedFile, type: DocumentType): void {
    this.files.update((files) => files.map((item) => (item === picked ? { ...item, type } : item)));
  }

  protected getSize({ file }: PickedFile): string {
    return formatFileSize(file.size);
  }

  protected upload(): void {
    const type = this.form.controls.type.value;
    const documents = this.files().flatMap((picked): ChosenDocument[] => {
      const contentType = getDocumentContentType(picked.file.name);
      return type === '' || contentType === null || picked.errorKey !== null
        ? []
        : [{ type: picked.type ?? type, file: picked.file, contentType }];
    });
    this.isMissingFile.set(this.files().length === 0);
    if (
      documents.length === 0 ||
      documents.length < this.files().length ||
      this.hasTooManyFiles()
    ) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save(documents)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ failed, error }) => {
          if (failed.length === 0) {
            this.dialogRef.close(true);
            return;
          }
          this.files.update((files) =>
            files.filter(({ file }) => failed.some((document) => document.file === file)),
          );
          this.showError(error);
        },
        error: (error: unknown) => {
          this.showError(error);
        },
      });
  }

  private showError(error: unknown): void {
    this.busy.set(false);
    this.errorToast.show(error, { form: this.form, labelPrefix: 'employees.fields.' });
  }

  /** The same rules as the API and S3, so a wrong file is refused before it is sent. */
  private checkFile(file: File): string | null {
    if (getDocumentContentType(file.name) === null) {
      return 'validation.fileType';
    }
    return file.size > DOCUMENT_MAX_BYTES ? 'validation.fileSize' : null;
  }
}
