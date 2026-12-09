import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { ApiClient, type ResponseData } from '@app/core/api/api-client';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { FileTransfer } from '@app/core/files/file-transfer';
import type {
  DocumentContentType,
  DocumentType,
  EmployeeDocument,
} from '@app/features/employees/models/employee-document';

/** A profile has a few documents: one page holds them all. */
const PAGE_SIZE = 100;

/** Whose documents: any profile through HR's routes, or the logged-in user's own. */
export type DocumentSource =
  { readonly kind: 'employee'; readonly employeeId: string } | { readonly kind: 'own' };

type DownloadLink = ResponseData<'/me/documents/{documentId}/download-url', 'get'>;

/** The documents of a profile through the API Client, and their files through File Transfer. */
@Injectable({ providedIn: 'root' })
export class DocumentsStore {
  private readonly api = inject(ApiClient);
  private readonly files = inject(FileTransfer);

  /** The list as states; each emission of `sources` loads it again. */
  watch(sources: Observable<DocumentSource>): Observable<ListState<EmployeeDocument>> {
    return sources.pipe(
      switchMap((source) => loadList<EmployeeDocument>(this.list(source))),
      keepRowsWhileLoading<EmployeeDocument>(),
    );
  }

  /** Asks for a 5-minute link (AC-4.02) and starts the download. */
  download(source: DocumentSource, documentId: string): Observable<void> {
    const link: Observable<DownloadLink> =
      source.kind === 'own'
        ? this.api.get('/me/documents/{documentId}/download-url', { path: { documentId } })
        : this.api.get('/employees/{id}/documents/{documentId}/download-url', {
            path: { id: source.employeeId, documentId },
          });
    return link.pipe(
      map(({ url }) => {
        this.files.download(url);
      }),
    );
  }

  delete(employeeId: string, documentId: string): Observable<void> {
    return this.api.delete('/employees/{id}/documents/{documentId}', {
      path: { id: employeeId, documentId },
    });
  }

  /**
   * The three steps of an upload (AC-4.01): a form from the API, the file posted to S3 with it,
   * then the file added to the profile.
   */
  upload(
    employeeId: string,
    type: DocumentType,
    file: File,
    contentType: DocumentContentType,
  ): Observable<EmployeeDocument> {
    const path = { id: employeeId };
    return this.api
      .post('/employees/{id}/document-uploads', { fileName: file.name, contentType }, { path })
      .pipe(
        switchMap((target) =>
          this.files
            .upload(target, file)
            .pipe(
              switchMap(() =>
                this.api.post(
                  '/employees/{id}/documents',
                  { uploadKey: target.uploadKey, type, fileName: file.name },
                  { path },
                ),
              ),
            ),
        ),
      );
  }

  private list(source: DocumentSource) {
    const query = { page: 1, pageSize: PAGE_SIZE };
    return source.kind === 'own'
      ? this.api.getPage('/me/documents', { query })
      : this.api.getPage('/employees/{id}/documents', {
          path: { id: source.employeeId },
          query,
        });
  }
}
