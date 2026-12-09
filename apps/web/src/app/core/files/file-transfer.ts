import { HttpClient } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { ApiError, ClientErrorCode } from '@app/core/api/api-error';

/** A pre-signed POST form from the API: where to post the file and the fields S3 checks. */
export interface UploadTarget {
  readonly url: string;
  readonly fields: Readonly<Record<string, string>>;
}

/**
 * HLD C3 "File Transfer": moves files straight between the browser and S3 with pre-signed URLs
 * the API gives (NFR-12, NFR-13). The requests go to S3, not to the API, so they carry no token.
 */
@Injectable({ providedIn: 'root' })
export class FileTransfer {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  /** Posts the file with the form's fields; S3 wants the file last. */
  upload(target: UploadTarget, file: File): Observable<void> {
    const form = new FormData();
    for (const [name, value] of Object.entries(target.fields)) {
      form.append(name, value);
    }
    form.append('file', file);
    return this.http.post(target.url, form, { responseType: 'text' }).pipe(
      map(() => undefined),
      catchError(() => throwError(() => new ApiError(ClientErrorCode.UPLOAD_FAILED, 0))),
    );
  }

  /** Opens a download link; S3 sends the file as an attachment, so the page stays. */
  download(url: string): void {
    const link = this.document.createElement('a');
    link.href = url;
    link.rel = 'noopener';
    link.click();
  }
}
