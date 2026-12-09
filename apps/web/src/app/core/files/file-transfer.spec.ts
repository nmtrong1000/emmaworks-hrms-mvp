import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiError } from '@app/core/api/api-error';
import { FileTransfer } from './file-transfer';

const TARGET = {
  url: 'https://documents.s3.test/',
  fields: { key: 'uploads/1', 'Content-Type': 'application/pdf', Policy: 'p' },
};

function setUp(): { files: FileTransfer; http: HttpTestingController } {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return { files: TestBed.inject(FileTransfer), http: TestBed.inject(HttpTestingController) };
}

describe('FileTransfer', () => {
  it('posts the form fields, then the file, to S3 without a token', async () => {
    const { files, http } = setUp();
    const file = new File(['%PDF'], 'hop-dong.pdf', { type: 'application/pdf' });
    const result = firstValueFrom(files.upload(TARGET, file));

    const request = http.expectOne('https://documents.s3.test/');
    const body = request.request.body as FormData;
    expect([...body.keys()]).toEqual(['key', 'Content-Type', 'Policy', 'file']);
    expect(body.get('file')).toBe(file);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush('', { status: 204, statusText: 'No Content' });

    await expect(result).resolves.toBeUndefined();
  });

  it('reports a file S3 refuses as UPLOAD_FAILED', async () => {
    const { files, http } = setUp();
    const result = firstValueFrom(files.upload(TARGET, new File(['x'], 'a.pdf')));

    http
      .expectOne('https://documents.s3.test/')
      .flush('<Error><Code>EntityTooLarge</Code></Error>', {
        status: 400,
        statusText: 'Bad Request',
      });

    await expect(result).rejects.toEqual(new ApiError('UPLOAD_FAILED', 0));
  });
});
