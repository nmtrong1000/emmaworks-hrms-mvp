import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  forkJoin,
  from,
  map,
  mergeMap,
  of,
  switchMap,
  toArray,
} from 'rxjs';
import { ApiClient, type Page, type ResponseData } from '@app/core/api/api-client';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { FileTransfer } from '@app/core/files/file-transfer';
import type {
  ChosenDocument,
  EmployeeDocument,
  UploadOutcome,
} from '@app/features/employees/models/employee-document';
import type { ProfileChangeInput } from '@app/features/employees/models/employee';

const PAGE_SIZE = 100;
/** Below what a browser and the API's rate limit take from one user. */
const FILES_AT_ONCE = 5;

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
      switchMap((source) => loadList<EmployeeDocument>(this.listAll(source))),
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

  deleteAll(employeeId: string, documentIds: readonly string[]): Observable<unknown> {
    return from(documentIds).pipe(
      mergeMap(
        (documentId) =>
          this.api.delete('/employees/{id}/documents/{documentId}', {
            path: { id: employeeId, documentId },
          }),
        FILES_AT_ONCE,
      ),
      toArray(),
    );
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

  /** Asks to add and delete documents of one's own profile, in one request. */
  requestChange(
    added: readonly ChosenDocument[],
    deleteDocumentIds: readonly string[],
  ): Observable<UploadOutcome> {
    return from(added).pipe(
      mergeMap((document) => this.uploadProposed(document), FILES_AT_ONCE),
      toArray(),
      switchMap((addDocuments) =>
        this.api.post('/me/profile-change-requests', {
          addDocuments,
          deleteDocumentIds: [...deleteDocumentIds],
        }),
      ),
      map(() => ({ failed: [], error: null })),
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

  /** One file that fails does not stop the others. */
  uploadAll(employeeId: string, documents: readonly ChosenDocument[]): Observable<UploadOutcome> {
    return from(documents).pipe(
      mergeMap(
        (document) =>
          this.upload(employeeId, document).pipe(
            map(() => null),
            catchError((error: unknown) => of({ document, error })),
          ),
        FILES_AT_ONCE,
      ),
      toArray(),
      map((results) => {
        const failures = results.filter((result) => result !== null);
        return {
          failed: failures.map(({ document }) => document),
          error: failures.at(0)?.error ?? null,
        };
      }),
    );
  }

  private listAll(source: DocumentSource): Observable<Page<readonly EmployeeDocument[]>> {
    return this.list(source, 1).pipe(
      switchMap((first) => {
        const pages = Math.ceil(first.pagination.total / PAGE_SIZE);
        const others = Array.from({ length: Math.max(0, pages - 1) }, (_item, index) =>
          this.list(source, index + 2),
        );
        return others.length === 0
          ? of(first)
          : forkJoin(others).pipe(
              map((rest) => ({
                ...first,
                items: [first, ...rest].flatMap(({ items }) => items),
              })),
            );
      }),
    );
  }

  private list(source: DocumentSource, page: number) {
    const query = { page, pageSize: PAGE_SIZE };
    return source.kind === 'own'
      ? this.api.getPage('/me/documents', { query })
      : this.api.getPage('/employees/{id}/documents', {
          path: { id: source.employeeId },
          query,
        });
  }
}
