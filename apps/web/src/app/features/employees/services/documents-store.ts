import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { ApiClient, type ResponseData } from '@app/core/api/api-client';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { FileTransfer } from '@app/core/files/file-transfer';
import type {
  ChosenDocument,
  EmployeeDocument,
} from '@app/features/employees/models/employee-document';
import type { ProfileChangeInput } from '@app/features/employees/models/employee';

const PAGE_SIZE = 100;

export type DocumentSource =
  { readonly kind: 'employee'; readonly employeeId: string } | { readonly kind: 'own' };

type ProposedUpload = NonNullable<ProfileChangeInput['addDocuments']>[number];
type DownloadLink = ResponseData<'/me/documents/{documentId}/download-url', 'get'>;

@Injectable({ providedIn: 'root' })
export class DocumentsStore {
  private readonly api = inject(ApiClient);
  private readonly files = inject(FileTransfer);

  watch(sources: Observable<DocumentSource>): Observable<ListState<EmployeeDocument>> {
    return sources.pipe(
      switchMap((source) => loadList<EmployeeDocument>(this.list(source))),
      keepRowsWhileLoading<EmployeeDocument>(),
    );
  }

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

  /** The file waits in S3 for the profile change request that names it. */
  uploadProposed({ type, file, contentType }: ChosenDocument): Observable<ProposedUpload> {
    return this.api
      .post('/me/document-uploads', { fileName: file.name, contentType })
      .pipe(
        switchMap((target) =>
          this.files
            .upload(target, file)
            .pipe(map(() => ({ uploadKey: target.uploadKey, type, fileName: file.name }))),
        ),
      );
  }

  downloadProposed(
    viewer: 'owner' | 'approver',
    requestId: string,
    documentId: string,
  ): Observable<void> {
    const path = { id: requestId, documentId };
    const link: Observable<DownloadLink> =
      viewer === 'owner'
        ? this.api.get('/me/profile-change-requests/{id}/documents/{documentId}/download-url', {
            path,
          })
        : this.api.get(
            '/employees/profile-change-requests/{id}/documents/{documentId}/download-url',
            { path },
          );
    return link.pipe(
      map(({ url }) => {
        this.files.download(url);
      }),
    );
  }

  upload(
    employeeId: string,
    { type, file, contentType }: ChosenDocument,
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
