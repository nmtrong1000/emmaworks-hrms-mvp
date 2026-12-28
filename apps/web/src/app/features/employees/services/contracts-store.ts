import { Injectable, inject } from '@angular/core';
import { Observable, map, of, switchMap } from 'rxjs';
import { ApiClient, type Page, type ResponseData } from '@app/core/api/api-client';
import { REQUEST_STATUSES } from '@app/core/api/enums';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { FileTransfer } from '@app/core/files/file-transfer';
import type {
  AppendixForm,
  ChosenSignedCopy,
  Contract,
  ContractChangeInput,
  ContractForm,
  ContractHistory,
  ContractSummary,
} from '@app/features/employees/models/contract';

const PAGE_SIZE = 100;

export type ContractSource =
  { readonly kind: 'employee'; readonly employeeId: string } | { readonly kind: 'own' };

/** A contract, or one of its appendices. */
export interface PaperId {
  readonly contractId: string;
  readonly appendixId: string | null;
}

type DownloadLink = ResponseData<'/me/contracts/{id}/signed-copy/download-url', 'get'>;
type KeptUpload = NonNullable<ContractChangeInput['signedCopy']>;

@Injectable({ providedIn: 'root' })
export class ContractsStore {
  private readonly api = inject(ApiClient);
  private readonly files = inject(FileTransfer);

  watch(sources: Observable<ContractSource>): Observable<ListState<ContractSummary>> {
    return sources.pipe(
      switchMap((source) => loadList<ContractSummary>(this.list(source))),
      keepRowsWhileLoading<ContractSummary>(),
    );
  }

  /** From the newest. */
  listOf(employeeId: string): Observable<readonly ContractSummary[]> {
    return this.list({ kind: 'employee', employeeId }).pipe(map(({ items }) => items));
  }

  get(id: string, isOwn: boolean): Observable<Contract> {
    return this.api.get(isOwn ? '/me/contracts/{id}' : '/contracts/{id}', { path: { id } });
  }

  getNextNumber(year: number): Observable<string> {
    return this.api
      .get('/contracts/next-number', { query: { year } })
      .pipe(map(({ number }) => number));
  }

  /** The history is saved first: the contract is checked against it. */
  create(
    employeeId: string,
    contract: ContractForm,
    history: ContractHistory | null,
  ): Observable<Contract> {
    const saved: Observable<unknown> =
      history === null
        ? of(null)
        : this.api.patch('/employees/{id}', history, { path: { id: employeeId } });
    return saved.pipe(switchMap(() => this.api.post('/contracts', { ...contract, employeeId })));
  }

  update(id: string, contract: ContractForm): Observable<unknown> {
    return this.api.patch('/contracts/{id}', contract, { path: { id } });
  }

  delete(id: string): Observable<unknown> {
    return this.api.delete('/contracts/{id}', { path: { id } });
  }

  addAppendix(id: string, appendix: AppendixForm): Observable<unknown> {
    return this.api.post('/contracts/{id}/appendices', appendix, { path: { id } });
  }

  updateAppendix(id: string, appendixId: string, appendix: AppendixForm): Observable<unknown> {
    return this.api.patch('/contracts/{id}/appendices/{appendixId}', appendix, {
      path: { id, appendixId },
    });
  }

  deleteAppendix(id: string, appendixId: string): Observable<unknown> {
    return this.api.delete('/contracts/{id}/appendices/{appendixId}', {
      path: { id, appendixId },
    });
  }

  attachSignedCopy(
    { contractId: id, appendixId }: PaperId,
    signedCopy: ChosenSignedCopy,
  ): Observable<unknown> {
    return this.uploadSignedCopy(signedCopy).pipe(
      switchMap((kept): Observable<unknown> =>
        appendixId === null
          ? this.api.post('/contracts/{id}/attach-signed-copy', kept, { path: { id } })
          : this.api.post('/contracts/{id}/appendices/{appendixId}/attach-signed-copy', kept, {
              path: { id, appendixId },
            }),
      ),
    );
  }

  deleteSignedCopy({ contractId: id, appendixId }: PaperId): Observable<unknown> {
    return appendixId === null
      ? this.api.delete('/contracts/{id}/signed-copy', { path: { id } })
      : this.api.delete('/contracts/{id}/appendices/{appendixId}/signed-copy', {
          path: { id, appendixId },
        });
  }

  downloadSignedCopy({ contractId: id, appendixId }: PaperId, isOwn: boolean): Observable<void> {
    if (appendixId === null) {
      return this.openLink(
        this.api.get(
          isOwn
            ? '/me/contracts/{id}/signed-copy/download-url'
            : '/contracts/{id}/signed-copy/download-url',
          { path: { id } },
        ),
      );
    }
    return this.openLink(
      this.api.get(
        isOwn
          ? '/me/contracts/{id}/appendices/{appendixId}/signed-copy/download-url'
          : '/contracts/{id}/appendices/{appendixId}/signed-copy/download-url',
        { path: { id, appendixId } },
      ),
    );
  }

  /** Downloads the Word file, filled in now from its template. */
  downloadWordFile({ contractId: id, appendixId }: PaperId): Observable<void> {
    return this.openLink(
      appendixId === null
        ? this.api.post('/contracts/{id}/make-file', null, { path: { id } })
        : this.api.post('/contracts/{id}/appendices/{appendixId}/make-file', null, {
            path: { id, appendixId },
          }),
    );
  }

  /** Sends a change of one's own contracts to a Manager. */
  requestChange(
    change: Omit<ContractChangeInput, 'signedCopy'>,
    signedCopy: ChosenSignedCopy | null,
    history: ContractHistory | null = null,
  ): Observable<unknown> {
    const upload: Observable<KeptUpload | undefined> =
      signedCopy === null ? of(undefined) : this.uploadSignedCopy(signedCopy);
    return upload.pipe(
      switchMap((kept) =>
        this.api.post('/me/profile-change-requests', {
          ...history,
          contractChange: { ...change, signedCopy: kept },
        }),
      ),
    );
  }

  /** Whether a change of one's own profile waits: there is one at a time. */
  hasPendingRequest(): Observable<boolean> {
    return this.api
      .getPage('/me/profile-change-requests', {
        query: { page: 1, pageSize: 1, status: [REQUEST_STATUSES.PENDING] },
      })
      .pipe(map(({ items }) => items.length > 0));
  }

  downloadProposedSignedCopy(viewer: 'owner' | 'approver', requestId: string): Observable<void> {
    return this.openLink(
      this.api.get(
        viewer === 'owner'
          ? '/me/profile-change-requests/{id}/contract-signed-copy/download-url'
          : '/employees/profile-change-requests/{id}/contract-signed-copy/download-url',
        { path: { id: requestId } },
      ),
    );
  }

  private uploadSignedCopy({ file, contentType }: ChosenSignedCopy): Observable<KeptUpload> {
    return this.api
      .post('/contracts/signed-copy-uploads', { fileName: file.name, contentType })
      .pipe(
        switchMap((target) =>
          this.files
            .upload(target, file)
            .pipe(map(() => ({ uploadKey: target.uploadKey, fileName: file.name }))),
        ),
      );
  }

  private openLink(link: Observable<DownloadLink>): Observable<void> {
    return link.pipe(
      map(({ url }) => {
        this.files.download(url);
      }),
    );
  }

  private list(source: ContractSource): Observable<Page<readonly ContractSummary[]>> {
    const query = { page: 1, pageSize: PAGE_SIZE };
    return source.kind === 'own'
      ? this.api.getPage('/me/contracts', { query }).pipe(
          map(({ items, pagination }) => ({
            items: items.map((contract) => ({
              ...contract,
              isSigned: contract.signedCopy !== null,
            })),
            pagination,
          })),
        )
      : this.api.getPage('/contracts', { query: { ...query, employeeId: source.employeeId } });
  }
}
