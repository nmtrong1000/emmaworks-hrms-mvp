import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { ApiClient, type Page, type QueryParams } from '@app/core/api/api-client';
import { FileTransfer } from '@app/core/files/file-transfer';
import {
  type ContractTemplate,
  type ContractTemplateKind,
  getTagMapFileName,
} from '@app/features/administration/models/contract-template';

@Injectable({ providedIn: 'root' })
export class ContractTemplatesStore {
  private readonly api = inject(ApiClient);
  private readonly files = inject(FileTransfer);

  list(query: QueryParams<'/contracts/templates'>): Observable<Page<readonly ContractTemplate[]>> {
    return this.api.getPage('/contracts/templates', { query });
  }

  replace(kind: ContractTemplateKind, file: File, tagMap: object): Observable<unknown> {
    const fileName = file.name;
    return this.api.post('/contracts/template-uploads', { fileName }).pipe(
      switchMap((target) => this.files.upload(target, file).pipe(map(() => target.uploadKey))),
      switchMap((uploadKey) =>
        this.api.post(
          '/contracts/templates/{kind}/replace',
          { uploadKey, fileName, tagMap: { ...tagMap } },
          { path: { kind } },
        ),
      ),
    );
  }

  /** Downloads the Word file and its tag map, as uploaded. */
  download(kind: ContractTemplateKind, fileName: string): Observable<void> {
    return this.api.get('/contracts/templates/{kind}/download-url', { path: { kind } }).pipe(
      map(({ url, tagMap }) => {
        this.files.download(url);
        this.files.saveJson(getTagMapFileName(fileName), tagMap);
      }),
    );
  }

  /** Downloads the template filled in with a made-up employee and contract. */
  downloadTrial(kind: ContractTemplateKind): Observable<void> {
    return this.api.post('/contracts/templates/{kind}/try', null, { path: { kind } }).pipe(
      map(({ url }) => {
        this.files.download(url);
      }),
    );
  }
}
