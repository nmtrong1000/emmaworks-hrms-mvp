import { DestroyRef, Injectable, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { type Observable, Subject, filter, map, switchMap, tap } from 'rxjs';
import { getErrorKey } from '@app/core/api/api-error';
import type { ListState } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import {
  DocumentUploadDialog,
  type DocumentUploadDialogData,
} from '@app/features/employees/components/document-upload-dialog';
import {
  type EmployeeDocument,
  MAX_REQUEST_DOCUMENTS,
} from '@app/features/employees/models/employee-document';
import { type DocumentSource, DocumentsStore } from './documents-store';

@Injectable()
export class DocumentsSection {
  private readonly store = inject(DocumentsStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  private readonly request = signal<{ source: DocumentSource; version: number } | null>(null);
  readonly busy = signal(false);
  readonly errorKey = signal<string | null>(null);
  /** One's own documents change by a request, which the page shows. */
  readonly requested = new Subject<void>();

  readonly state = toSignal(
    this.store.watch(
      toObservable(this.request).pipe(
        filter((request) => request !== null),
        map(({ source }) => source),
      ),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<EmployeeDocument> },
  );

  setSource(source: DocumentSource): void {
    this.request.update((current) => ({ source, version: (current?.version ?? 0) + 1 }));
  }

  /** One's own documents change by one request, so it also deletes the selected ones. */
  upload(selected: readonly EmployeeDocument[]): void {
    const source = this.request()?.source;
    if (source === undefined) {
      return;
    }
    const isOwn = source.kind === 'own';
    if (isOwn && selected.length > MAX_REQUEST_DOCUMENTS) {
      this.errorKey.set('employees.documents.tooMany');
      return;
    }
    this.errorKey.set(null);
    this.dialog
      .open<DocumentUploadDialog, DocumentUploadDialogData, true>(
        DocumentUploadDialog,
        createDialogConfig(
          {
            confirm: isOwn ? 'employees.profile.submit' : 'common.actions.upload',
            deleteCount: isOwn ? selected.length : 0,
            maxFiles: isOwn ? MAX_REQUEST_DOCUMENTS : null,
            save: (documents) =>
              isOwn
                ? this.store.requestChange(
                    documents,
                    selected.map(({ id }) => id),
                  )
                : this.store.uploadAll(source.employeeId, documents).pipe(
                    tap(({ failed }) => {
                      if (failed.length > 0) {
                        this.setSource(source);
                      }
                    }),
                  ),
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.finish(source, 'employees.documents.uploaded');
      });
  }

  download(document: EmployeeDocument): void {
    const request = this.request();
    if (request === null) {
      return;
    }
    this.busy.set(true);
    this.errorKey.set(null);
    this.store
      .download(request.source, document.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  delete(selected: readonly EmployeeDocument[]): void {
    const source = this.request()?.source;
    if (source === undefined) {
      return;
    }
    const isOwn = source.kind === 'own';
    if (isOwn && selected.length > MAX_REQUEST_DOCUMENTS) {
      this.errorKey.set('employees.documents.tooMany');
      return;
    }
    const ids = selected.map(({ id }) => id);
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'employees.documents.deleteTitle',
            message: isOwn
              ? 'employees.documents.deleteOwnConfirm'
              : 'employees.documents.deleteConfirm',
            confirm: isOwn ? 'employees.profile.submit' : 'common.actions.delete',
            parameters: { count: String(selected.length) },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap((): Observable<unknown> => {
          this.busy.set(true);
          this.errorKey.set(null);
          return isOwn
            ? this.store.requestChange([], ids)
            : this.store.deleteAll(source.employeeId, ids);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.finish(source, 'employees.documents.deleted');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorKey.set(getErrorKey(error));
          // Some may be gone already.
          this.setSource(source);
        },
      });
  }

  private finish(source: DocumentSource, savedKey: string): void {
    if (source.kind === 'own') {
      this.notifier.show('employees.profile.submitted');
      this.requested.next();
    } else {
      this.notifier.show(savedKey);
      this.setSource(source);
    }
  }
}
