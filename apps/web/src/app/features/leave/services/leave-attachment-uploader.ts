import { Injectable, inject } from '@angular/core';
import { type Observable, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { FileTransfer } from '@app/core/files/file-transfer';
import { type LeaveRequest, getAttachmentContentType } from '@app/features/leave/models/leave';

@Injectable({ providedIn: 'root' })
export class LeaveAttachmentUploader {
  private readonly api = inject(ApiClient);
  private readonly files = inject(FileTransfer);

  upload(requestId: string, file: File): Observable<LeaveRequest> {
    const path = { id: requestId };
    const contentType = getAttachmentContentType(file.name);
    if (contentType === null) {
      throw new Error('The file was not checked before the upload');
    }
    return this.api
      .post(
        '/me/leave-requests/{id}/attachment-uploads',
        { fileName: file.name, contentType },
        { path },
      )
      .pipe(
        switchMap((target) =>
          this.files
            .upload(target, file)
            .pipe(
              switchMap(() =>
                this.api.post(
                  '/me/leave-requests/{id}/attach',
                  { uploadKey: target.uploadKey, fileName: file.name },
                  { path },
                ),
              ),
            ),
        ),
      );
  }
}
