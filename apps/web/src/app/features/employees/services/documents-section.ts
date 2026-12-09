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

/**
 * State and actions of the documents section on a page: provide it in the page's `providers`,
 * set the source once the profile is known, and bind the section to it (AC-4.01, AC-4.02).
 */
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

  /** Loads the documents of this source; again when it is set again. */
  setSource(source: DocumentSource): void {
    this.request.update((current) => ({ source, version: (current?.version ?? 0) + 1 }));
  }

  upload(): void {
    const employeeId = this.getEmployeeId();
    if (employeeId === null) {
      return;
    }
    this.dialog
      .open<DocumentUploadDialog, DocumentUploadDialogData, EmployeeDocument>(
        DocumentUploadDialog,
        createDialogConfig({ employeeId }, this.injector),
      )
      .afterClosed()
      .pipe(
        filter((document) => document !== undefined),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('employees.documents.uploaded', 3000);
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
          this.notifier.show('employees.documents.deleted', 3000);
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

  /** Upload and delete go through HR's routes, by employee. */
  private getEmployeeId(): string | null {
    const source = this.request()?.source;
    return source?.kind === 'employee' ? source.employeeId : null;
  }
}
