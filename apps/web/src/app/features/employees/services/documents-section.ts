import { DestroyRef, Injectable, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { filter, map, switchMap } from 'rxjs';
import { getErrorKey } from '@app/core/api/api-error';
import type { ListState } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import {
  DocumentUploadDialog,
  type DocumentUploadDialogData,
} from '@app/features/employees/components/document-upload-dialog';
import type { EmployeeDocument } from '@app/features/employees/models/employee-document';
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

  upload(): void {
    const employeeId = this.getEmployeeId();
    if (employeeId === null) {
      return;
    }
    this.dialog
      .open<DocumentUploadDialog, DocumentUploadDialogData, true>(
        DocumentUploadDialog,
        createDialogConfig(
          {
            title: 'employees.documents.uploadTitle',
            confirm: 'common.actions.upload',
            save: (document) => this.store.upload(employeeId, document),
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
        this.notifier.show('employees.documents.uploaded');
        this.reload();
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

  delete(document: EmployeeDocument): void {
    const employeeId = this.getEmployeeId();
    if (employeeId === null) {
      return;
    }
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'employees.documents.deleteTitle',
            message: 'employees.documents.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { name: document.fileName },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          this.errorKey.set(null);
          return this.store.delete(employeeId, document.id);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifier.show('employees.documents.deleted');
          this.reload();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  private reload(): void {
    const request = this.request();
    if (request !== null) {
      this.setSource(request.source);
    }
  }

  /** Upload and delete go through the routes of the employee, never through the own ones. */
  private getEmployeeId(): string | null {
    const source = this.request()?.source;
    return source?.kind === 'employee' ? source.employeeId : null;
  }
}
